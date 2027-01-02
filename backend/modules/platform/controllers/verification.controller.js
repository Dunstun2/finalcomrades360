const { User, Otp, VerifiedContact } = require('../../../database/models.registry');
const { sendMessage } = require('../../../utils/messageService');
const { sendEmail } = require('../../../utils/mailer');
const { normalizeKenyanPhone, isValidEmail } = require('../../../middleware/validators');
const { getDynamicMessage } = require('../../../utils/templateUtils');
const { mirrorOtpToSocket } = require('../../../utils/otpUtils');
const { sanitizeUserPayload } = require('../../../utils/userUtils');

const isPlaceholderEmail = (email) => {
    const lower = String(email || '').trim().toLowerCase();
    return !lower ||
        lower.startsWith('noemail_') ||
        lower.includes('@placeholder.local') ||
        lower.includes('@comrades360.placeholder');
};

/**
 * Calculate and return user verification status
 * Checks 4 requirements: profile, address, email, phone
 */
const getVerificationStatus = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const user = await User.findByPk(userId, {
            attributes: [
                'id', 'name', 'email', 'phone', 'role',
                'gender', 'dateOfBirth', 'bio',
                'county', 'town', 'estate', 'houseNumber',
                'emailVerified', 'phoneVerified', 'isVerified', 'nationalIdUrl', 'nationalIdStatus', 'nationalIdRejectionReason'
            ]
        });

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const isSuperAdmin = ['superadmin', 'super_admin', 'admin'].includes(user.role);

        console.log(`[Verification] User: ${user.email}, Role: ${user.role}, IsSuperAdmin: ${isSuperAdmin}, NatID: ${user.nationalIdUrl}`);

        const hasRealEmail = Boolean(
            user.email &&
            !String(user.email).startsWith('noemail_') &&
            !String(user.email).includes('@placeholder.local') &&
            !String(user.email).includes('@comrades360.placeholder')
        );
        const hasRealPhone = Boolean(
            user.phone &&
            !String(user.phone).startsWith('nophone_') &&
            !String(user.phone).startsWith('placeholder-')
        );

        // Check each requirement
        const checks = {
            profileComplete: isSuperAdmin || !!(user.gender && user.dateOfBirth),
            addressComplete: isSuperAdmin || !!(user.county && user.town && user.estate && user.houseNumber),
            hasRealEmail: isSuperAdmin || hasRealEmail,
            hasRealPhone: isSuperAdmin || hasRealPhone,
            emailVerified: isSuperAdmin || (hasRealEmail && user.emailVerified === true),
            phoneVerified: isSuperAdmin || (hasRealPhone && user.phoneVerified === true),
            nationalIdApproved: isSuperAdmin || user.nationalIdStatus === 'approved',
            nationalIdStatus: user.nationalIdStatus || 'none'
        };

        // Calculate if fully verified (only use essential boolean checks)
        const essentialChecks = {
            emailVerified: checks.emailVerified,
            phoneVerified: checks.phoneVerified,
            nationalIdApproved: checks.nationalIdApproved
        };
        const allVerified = Object.values(essentialChecks).every(v => v === true);

        // Update isVerified field if status changed
        if (typeof user.recalculateIsVerified === 'function') {
            await user.recalculateIsVerified();
        }

        // Determine missing steps for better UX
        const missingSteps = [];
        if (!checks.emailVerified) {
            missingSteps.push({
                step: hasRealEmail ? 'emailVerified' : 'emailMissing',
                title: hasRealEmail ? 'Verify Your Email' : 'Add an Email Address',
                description: hasRealEmail ? 'Confirm your email address' : 'An email address is required for role verification and security',
                link: '/customer/settings'
            });
        }
        if (!checks.phoneVerified) {
            missingSteps.push({
                step: hasRealPhone ? 'phoneVerified' : 'phoneMissing',
                title: hasRealPhone ? 'Verify Your Phone' : 'Add a Phone Number',
                description: hasRealPhone ? 'Confirm your phone number via SMS/WhatsApp code' : 'A verified phone number is required to place orders and apply for roles',
                link: '/customer/settings'
            });
        }
        if (!checks.nationalIdApproved) {
            const status = user.nationalIdStatus || 'none';
            let title = 'Upload National ID';
            let description = 'Upload a copy of your National ID for verification';

            if (status === 'pending') {
                title = 'National ID Pending Approval';
                description = 'Your document is under review. Please wait for admin approval.';
            } else if (status === 'rejected') {
                title = 'National ID Rejected';
                description = `Reason: ${user.nationalIdRejectionReason || 'Document invalid'}. Please re-upload.`;
            }

            missingSteps.push({
                step: 'nationalIdByAdmin',
                title,
                description,
                link: '/account/id-upload',
                status: status
            });
        }

        const safeUserData = sanitizeUserPayload(user.toJSON ? user.toJSON() : user);

        res.json({
            success: true,
            isFullyVerified: allVerified,
            checks,
            nationalIdStatus: user.nationalIdStatus,
            nationalIdRejectionReason: user.nationalIdRejectionReason,
            missingSteps,
            completionPercentage: Math.round((Object.values(essentialChecks).filter(v => v).length / Object.keys(essentialChecks).length) * 100),
            userData: {
                name: safeUserData.name || '',
                email: safeUserData.email || '',
                phone: safeUserData.phone || '',
                hasEmail: safeUserData.hasEmail,
                hasPhone: safeUserData.hasPhone,
                gender: user.gender,
                dateOfBirth: user.dateOfBirth,
                county: user.county,
                town: user.town,
                estate: user.estate,
                houseNumber: user.houseNumber
            }
        });

    } catch (error) {
        next(error);
    }
};

/**
 * Request Phone Verification OTP
 */
const requestPhoneVerificationOtp = async (req, res, next) => {
    try {
        const { phone, email, socketId, forceResend = false, method = 'sms' } = req.body;
        if (!phone) return res.status(400).json({ message: 'Phone number is required' });

        const normalizedPhone = normalizeKenyanPhone(phone);
        if (!normalizedPhone) return res.status(400).json({ message: 'Invalid Kenyan phone number' });

        const cleanMethod = ['sms', 'whatsapp', 'email'].includes(String(method).toLowerCase())
            ? String(method).toLowerCase()
            : 'sms';

        let targetEmail = null;
        if (cleanMethod === 'email') {
            const candidate = (email && String(email).trim()) || (req.user?.id ? (await User.findByPk(req.user.id, { attributes: ['email'] }))?.email : '');
            if (!candidate || isPlaceholderEmail(candidate) || !isValidEmail(String(candidate).trim())) {
                return res.status(400).json({ message: 'A valid email address is required to send the verification code via email.' });
            }
            targetEmail = String(candidate).trim();
        }

        // Reuse existing active OTP if requested within cooldown to prevent mobile app-switch duplicate sends
        const now = new Date();
        const existingOtp = await Otp.findOne({
            where: { phone: normalizedPhone },
            order: [['createdAt', 'DESC']]
        });
        if (!forceResend && existingOtp && existingOtp.expiresAt > now && !existingOtp.isVerified) {
            const ageMs = now.getTime() - new Date(existingOtp.createdAt).getTime();
            if (ageMs < 2 * 60 * 1000) {
                if (socketId || normalizedPhone) {
                    const { mirrorOtp } = require('../../../utils/otpUtils');
                    mirrorOtp(normalizedPhone, existingOtp.otp, 'phoneVerification', socketId);
                }
                return res.json({
                    success: true,
                    reused: true,
                    expiresAt: existingOtp.expiresAt,
                    message: 'A verification code was already sent. Please enter it below.'
                });
            }
        }

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        // Clear existing OTPs for this phone
        await Otp.destroy({ where: { phone: normalizedPhone } });

        // Create new OTP
        const createdOtp = await Otp.create({
            phone: normalizedPhone,
            email: targetEmail,
            otp,
            expiresAt
        });

        const cleanOtp = String(otp).trim();
        const { getWebOtpDomain } = require('../../../utils/otpUtils');
        const webOtpDomain = getWebOtpDomain(req);
        const message = await getDynamicMessage(
            'phoneVerification',
            `Your Comrades360 verification code is: ${cleanOtp}. Valid for 10 minutes.\n\n@${webOtpDomain} #${cleanOtp}`,
            { otp: cleanOtp }
        );

        try {
            if (cleanMethod === 'email') {
                console.log(`[Verification] 📧 Sending OTP ${otp} for phone ${normalizedPhone} via EMAIL to ${targetEmail}`);
                await sendEmail(targetEmail, 'Your Comrades360 Phone Verification Code', message);
            } else {
                console.log(`[Verification] 🚀 Sending OTP ${otp} to ${normalizedPhone} via ${cleanMethod}`);
                await sendMessage(normalizedPhone, message, cleanMethod);
            }
        } catch (sendErr) {
            await createdOtp.destroy().catch(() => { });
            console.error(`[Verification] ❌ Send via ${cleanMethod} failed:`, sendErr.message);
            return res.status(503).json({
                success: false,
                message: cleanMethod === 'email'
                    ? 'Email delivery failed on the server. Please try WhatsApp or SMS instead.'
                    : `Failed to send code via ${cleanMethod.toUpperCase()}. Please try another method.`
            });
        }

        if (socketId || normalizedPhone) {
            const { mirrorOtp } = require('../../../utils/otpUtils');
            mirrorOtp(normalizedPhone, otp, 'phoneVerification', socketId);
        }

        res.json({
            success: true,
            reused: false,
            method: cleanMethod,
            expiresAt,
            message: cleanMethod === 'email'
                ? `Verification code sent to ${targetEmail}`
                : 'Verification code sent successfully'
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Verify Phone OTP and update user
 */
const verifyPhoneOtp = async (req, res, next) => {
    try {
        const { phone, otp } = req.body;
        const userId = req.user.id;

        if (!phone || !otp) return res.status(400).json({ message: 'Phone and OTP are required' });

        const normalizedPhone = normalizeKenyanPhone(phone);
        if (!normalizedPhone) return res.status(400).json({ message: 'Invalid phone format' });

        // Check if OTP is valid
        const otpRecord = await Otp.findOne({
            where: { phone: normalizedPhone, otp }
        });

        if (!otpRecord) return res.status(400).json({ message: 'Invalid verification code' });
        if (new Date() > otpRecord.expiresAt) {
            await otpRecord.destroy();
            return res.status(400).json({ message: 'Verification code has expired' });
        }

        // OTP is valid, update user
        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.phone = normalizedPhone;
        user.phoneVerified = true;
        await user.save();

        if (typeof user.recalculateIsVerified === 'function') {
            await user.recalculateIsVerified();
        }

        // Cleanup
        await otpRecord.destroy();

        res.json({
            success: true,
            message: 'Phone number verified successfully',
            phone: normalizedPhone
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Request OTP for Guest Checkout (No Auth Required)
 */
const requestGuestPhoneOtp = async (req, res, next) => {
    try {
        const { phone, email, method = 'sms', socketId, forceResend = false } = req.body;
        if (!phone) return res.status(400).json({ message: 'Phone number is required' });

        const normalizedPhone = normalizeKenyanPhone(phone);
        if (!normalizedPhone) return res.status(400).json({ message: 'Invalid Kenyan phone number' });

        const cleanMethod = ['sms', 'whatsapp', 'email'].includes(String(method).toLowerCase())
            ? String(method).toLowerCase()
            : 'sms';

        let targetEmail = null;
        if (cleanMethod === 'email') {
            const cleanCandidate = String(email || '').trim();
            if (!cleanCandidate || isPlaceholderEmail(cleanCandidate) || !isValidEmail(cleanCandidate)) {
                return res.status(400).json({ message: 'Please enter a valid email address to receive the verification code.' });
            }
            targetEmail = cleanCandidate;
        }

        const now = new Date();
        const existingOtp = await Otp.findOne({
            where: { phone: normalizedPhone },
            order: [['createdAt', 'DESC']]
        });

        if (existingOtp && existingOtp.expiresAt > now) {
            if (existingOtp.isVerified) {
                return res.json({
                    success: true,
                    alreadyVerified: true,
                    message: 'Phone number is already verified.'
                });
            }
            const ageMs = now.getTime() - new Date(existingOtp.createdAt).getTime();
            if (!forceResend && ageMs < 2 * 60 * 1000) {
                if (socketId || normalizedPhone) {
                    const { mirrorOtp } = require('../../../utils/otpUtils');
                    mirrorOtp(normalizedPhone, existingOtp.otp, 'guestCheckout', socketId);
                }
                return res.json({
                    success: true,
                    reused: true,
                    method: cleanMethod,
                    expiresAt: existingOtp.expiresAt,
                    message: 'A verification code was already sent. Please enter it below.'
                });
            }
        }

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        // Clear existing OTPs for this phone
        await Otp.destroy({ where: { phone: normalizedPhone } });

        // Create new OTP
        const createdOtp = await Otp.create({
            phone: normalizedPhone,
            email: targetEmail,
            otp,
            expiresAt,
            isVerified: false
        });

        // Send OTP via chosen method (sms, whatsapp, or email)
        const cleanOtp = String(otp).trim();
        const { getWebOtpDomain } = require('../../../utils/otpUtils');
        const webOtpDomain = getWebOtpDomain(req);
        const message = await getDynamicMessage(
            'guestCheckoutOtp',
            `Your Comrades360 guest checkout code is: ${cleanOtp}. Valid for 10 minutes.\n\n@${webOtpDomain} #${cleanOtp}`,
            { otp: cleanOtp }
        );

        try {
            if (cleanMethod === 'email') {
                console.log(`[GuestVerification] 📧 Sending OTP ${otp} for phone ${normalizedPhone} via EMAIL to ${targetEmail}`);
                await sendEmail(
                    targetEmail,
                    'Comrades360 Phone Verification Code',
                    `Your verification code to verify phone number ${normalizedPhone} on Comrades360 is: ${cleanOtp}\n\nValid for 10 minutes.`
                );
            } else {
                console.log(`[GuestVerification] 🚀 Sending OTP ${otp} to ${normalizedPhone} via ${cleanMethod}`);
                await sendMessage(normalizedPhone, message, cleanMethod);
            }
        } catch (sendErr) {
            // Remove undelivered OTP so retry doesn't reuse a code that was never sent
            await createdOtp.destroy().catch(() => { });
            const errMsg = sendErr.message || '';
            console.error(`[GuestVerification] ❌ Message dispatch failed: ${errMsg}`);

            if (cleanMethod === 'email') {
                return res.status(503).json({
                    success: false,
                    message: 'Email delivery failed on the server. Please try WhatsApp or SMS instead.',
                    code: 'EMAIL_SEND_FAILED'
                });
            }

            // WhatsApp not ready — return a clear 503 so the frontend can show a proper message
            if (errMsg.includes('not ready') || errMsg.includes('QR code') || errMsg.includes('WhatsApp Dispatch Failed')) {
                return res.status(503).json({
                    success: false,
                    message: 'WhatsApp service is temporarily unavailable. Try Email or SMS instead.',
                    code: 'WHATSAPP_NOT_READY'
                });
            }
            // Re-throw other unexpected send errors
            throw sendErr;
        }

        if (socketId || normalizedPhone) {
            const { mirrorOtp } = require('../../../utils/otpUtils');
            mirrorOtp(normalizedPhone, otp, 'guestCheckout', socketId);
        }

        res.json({
            success: true,
            reused: false,
            method: cleanMethod,
            expiresAt,
            message: cleanMethod === 'email'
                ? `Verification code sent to ${targetEmail}`
                : 'Verification code sent to your phone'
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Verify OTP for Guest Checkout (No Auth Required)
 */
const verifyGuestPhoneOtp = async (req, res, next) => {
    try {
        const { phone, otp } = req.body;
        if (!phone || !otp) return res.status(400).json({ message: 'Phone and OTP are required' });

        const normalizedPhone = normalizeKenyanPhone(phone);
        if (!normalizedPhone) return res.status(400).json({ message: 'Invalid phone format' });

        // Check if OTP is valid
        const otpRecord = await Otp.findOne({
            where: { phone: normalizedPhone, otp }
        });

        if (!otpRecord) return res.status(400).json({ message: 'Invalid verification code' });
        if (new Date() > otpRecord.expiresAt) {
            await otpRecord.destroy();
            return res.status(400).json({ message: 'Verification code has expired' });
        }

        // Mark as verified but DON'T destroy yet (order placement will check this)
        otpRecord.isVerified = true;
        // Extend expiry for order placement (30 mins from now)
        otpRecord.expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await otpRecord.save();

        // Also permanently remember this contact as verified
        const existingVerified = await VerifiedContact.findOne({ where: { phone: normalizedPhone } });
        if (!existingVerified) {
            await VerifiedContact.create({ phone: normalizedPhone });
        }

        res.json({
            success: true,
            message: 'Phone number verified successfully'
        });
    } catch (error) {
        next(error);
    }
};

const approveNationalId = async (req, res, next) => {
    const { userId } = req.params;
    try {
        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.nationalIdStatus = 'approved';
        await user.save();

        if (typeof user.recalculateIsVerified === 'function') {
            await user.recalculateIsVerified();
        }

        res.json({ message: 'National ID approved successfully' });
    } catch (error) {
        next(error);
    }
};

const rejectNationalId = async (req, res, next) => {
    const { userId } = req.params;
    const { reason } = req.body;
    try {
        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.nationalIdStatus = 'rejected';
        user.nationalIdRejectionReason = reason;
        await user.save();

        if (typeof user.recalculateIsVerified === 'function') {
            await user.recalculateIsVerified();
        }

        res.status(200).json({ message: 'National ID rejected successfully' });
    } catch (error) {
        next(error);
    }
};

/**
 * Check if a phone number exists in the system
 */
const checkPhoneStatus = async (req, res, next) => {
    try {
        const { phone } = req.query;
        if (!phone) return res.status(400).json({ message: 'Phone number is required' });

        const normalizedPhone = normalizeKenyanPhone(phone);
        if (!normalizedPhone) return res.status(400).json({ message: 'Invalid phone format' });

        // Check if the phone is verified by a registered user
        const user = await User.findOne({ where: { phone: normalizedPhone } });
        let isVerified = false;

        if (user && user.phoneVerified) {
            isVerified = true;
        } else {
            // Check if it's in the standalone VerifiedContact table
            const verifiedContact = await VerifiedContact.findOne({ where: { phone: normalizedPhone } });
            if (verifiedContact) {
                isVerified = true;
            }
        }

        // Check if there is an active, unexpired OTP for this phone (helpful on mobile tab reloads)
        const activeOtp = await Otp.findOne({
            where: { phone: normalizedPhone },
            order: [['createdAt', 'DESC']]
        });
        const now = new Date();
        const hasValidVerifiedOtp = Boolean(activeOtp && activeOtp.isVerified && activeOtp.expiresAt > now);
        const hasActiveOtp = Boolean(activeOtp && !activeOtp.isVerified && activeOtp.expiresAt > now);
        if (hasValidVerifiedOtp) {
            isVerified = true;
        }

        res.json({
            success: true,
            exists: !!user,
            isVerified,
            hasActiveOtp,
            otpExpiresAt: hasActiveOtp ? activeOtp.expiresAt : null,
            phone: normalizedPhone
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getVerificationStatus,
    requestPhoneVerificationOtp,
    verifyPhoneOtp,
    requestGuestPhoneOtp,
    verifyGuestPhoneOtp,
    approveNationalId,
    rejectNationalId,
    checkPhoneStatus
};
