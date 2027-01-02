const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { RoleApplication, User, Notification, JobOpening, sequelize } = require('../../../database/models.registry');
const { Op } = require('sequelize');
const { normalizeKenyanPhone, getKenyanPhoneVariants, isValidEmail } = require('../../../middleware/validators');
const { generateUniqueReferralCode } = require('../../../utils/referralUtils');
const {
  createNotification,
  notifyRoleApplicationSubmitted,
  notifyRoleApplicationStatusUpdate
} = require('../../../utils/notificationHelpers');

const normalizeRoleSlug = (val, fallback = '') => {
  const cleaned = String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
};

// Helper function to handle file uploads
const handleFileUpload = (file, path) => {
  if (!file) return null;
  // Remove the 'uploads' prefix from the path since we're serving from /uploads
  const normalizedPath = file.path.replace(/\\/g, '/');
  return normalizedPath.split('uploads/')[1];
};

const saveDraftApplication = async (req, res) => {
  try {
    const {
      userId, appliedRole, reason, university, studentId, referees, jobOpeningId,
      fullName, phoneNumber, emailAddress, currentLocation,
      education, experience, skills,
      availability, expectedRemuneration,
      motivationLetterUrl, cvUrl, supportingDocuments
    } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required.'
      });
    }

    // Check if user is verified
    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check if user already has this role
    const userRoles = user.roles || ['customer'];
    const normalizedAppliedRole = normalizeRoleSlug(appliedRole, 'seller');
    if (userRoles.includes(normalizedAppliedRole)) {
      console.log('❌ saveDraft: User already has role:', normalizedAppliedRole);
      return res.status(400).json({
        success: false,
        message: 'You already have this role. You cannot apply for a role you currently hold.'
      });
    }

    // Check if user already has a pending application for this role
    const existingApplication = await RoleApplication.findOne({
      where: {
        userId,
        appliedRole: normalizedAppliedRole,
        status: 'pending'
      }
    });

    if (existingApplication) {
      console.log('❌ saveDraft: Pending application exists for role:', normalizedAppliedRole);
      return res.status(400).json({
        success: false,
        message: 'You already have a pending application for this role. You cannot create a new draft until it is reviewed.'
      });
    }

    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(user.role);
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

    if (!isAdmin && (!hasRealEmail || !user.emailVerified || !hasRealPhone || !user.phoneVerified)) {
      return res.status(422).json({
        success: false,
        code: 'PROFILE_INCOMPLETE',
        missing: [
          ...(!hasRealEmail || !user.emailVerified ? ['email'] : []),
          ...(!hasRealPhone || !user.phoneVerified ? ['phone'] : [])
        ],
        message: 'To apply for a role, your account must have both a verified email and phone number. Please complete your profile verification first.'
      });
    }

    if (!isAdmin && !user.isVerified) {
      return res.status(403).json({
        success: false,
        message: 'Account verification required. Please complete your profile and ID verification first.'
      });
    }

    // Handle referees data (new individual fields or old JSON format)
    let parsedReferees = [];

    // Check for new individual referee fields first
    if (req.body.referee1Name && req.body.referee1Phone && req.body.referee2Name && req.body.referee2Phone) {
      parsedReferees = [
        { name: req.body.referee1Name.trim(), contact: normalizeKenyanPhone(req.body.referee1Phone) || req.body.referee1Phone.trim() },
        { name: req.body.referee2Name.trim(), contact: normalizeKenyanPhone(req.body.referee2Phone) || req.body.referee2Phone.trim() }
      ];
    } else if (referees) {
      // Fall back to old JSON format
      try {
        const raw = typeof referees === 'string' ? JSON.parse(referees) : referees;
        if (Array.isArray(raw)) {
          parsedReferees = raw.map(r => ({
            name: r.name ? String(r.name).trim() : '',
            contact: normalizeKenyanPhone(r.phone || r.contact) || String(r.phone || r.contact || '').trim()
          }));
        }
      } catch (error) {
        console.log('📋 Invalid referees format in draft:', referees);
        parsedReferees = [];
      }
    }

    // Check if user already has a draft for this role
    let existingDraft = await RoleApplication.findOne({
      where: {
        userId,
        appliedRole: normalizedAppliedRole,
        status: 'draft'
      }
    });

    // Handle file uploads


    let studentIdFrontUrl = null;
    let studentIdBackUrl = null;

    if (req.files?.['studentIdFront']?.[0]) {
      studentIdFrontUrl = handleFileUpload(req.files['studentIdFront'][0], 'student-ids');
    }

    if (req.files?.['studentIdBack']?.[0]) {
      studentIdBackUrl = handleFileUpload(req.files['studentIdBack'][0], 'student-ids');
    }

    const normalizedJobOpeningId = (jobOpeningId !== undefined && jobOpeningId !== null && String(jobOpeningId).trim() !== '')
      ? parseInt(jobOpeningId, 10) || null
      : null;

    const applicationData = {
      userId,
      appliedRole: normalizedAppliedRole,
      reason: reason || null,
      university: university || null,
      studentId: studentId || null,
      referees: parsedReferees,
      jobOpeningId: normalizedJobOpeningId,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      status: 'draft'
    };


    if (studentIdFrontUrl) applicationData.studentIdFrontUrl = studentIdFrontUrl;
    if (studentIdBackUrl) applicationData.studentIdBackUrl = studentIdBackUrl;

    let application;
    if (existingDraft) {
      // Update existing draft
      await existingDraft.update(applicationData);
      application = existingDraft;
    } else {
      // Create new draft
      application = await RoleApplication.create(applicationData);
    }

    res.status(200).json({
      success: true,
      message: 'Draft saved successfully',
      data: application
    });
  } catch (error) {
    console.error('Error saving draft application:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save draft',
      error: error.message
    });
  }
};

const createRoleApplication = async (req, res) => {
  try {
    const {
      userId, appliedRole, reason, university, studentId, referees, jobOpeningId,
      fullName, phoneNumber, emailAddress, currentLocation,
      education, experience, skills,
      availability, expectedRemuneration,
      motivationLetterUrl, cvUrl, supportingDocuments
    } = req.body;
    console.log('📝 createRoleApplication Request Body:', JSON.stringify(req.body, null, 2));
    console.log('📂 createRoleApplication Files:', req.files ? Object.keys(req.files) : 'No files');

    if (!userId || !appliedRole) {
      return res.status(400).json({
        success: false,
        message: 'User ID and applied role are required.'
      });
    }

    // Check if user is verified
    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check if user already has this role
    const userRoles = user.roles || ['customer'];
    const normalizedAppliedRole = normalizeRoleSlug(appliedRole, 'seller');
    if (userRoles.includes(normalizedAppliedRole)) {
      console.log('❌ createRoleApplication: User already has role:', normalizedAppliedRole);
      return res.status(400).json({
        success: false,
        message: 'You already have this role. You cannot apply for a role you currently hold.'
      });
    }

    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(user.role);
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

    if (!isAdmin && (!hasRealEmail || !user.emailVerified || !hasRealPhone || !user.phoneVerified)) {
      return res.status(422).json({
        success: false,
        code: 'PROFILE_INCOMPLETE',
        missing: [
          ...(!hasRealEmail || !user.emailVerified ? ['email'] : []),
          ...(!hasRealPhone || !user.phoneVerified ? ['phone'] : [])
        ],
        message: 'To apply for a role, your account must have both a verified email and phone number. Please complete your profile verification first.'
      });
    }

    if (!isAdmin && !user.isVerified) {
      return res.status(403).json({
        success: false,
        message: 'Account verification required. Please complete your profile and ID verification first.'
      });
    }

    // Check if user already has a pending application for this role
    const existingApplication = await RoleApplication.findOne({
      where: {
        userId,
        appliedRole: normalizedAppliedRole,
        status: 'pending'
      }
    });

    if (existingApplication) {
      console.log('❌ Pending application exists');
      return res.status(400).json({
        success: false,
        message: 'You already have a pending application for this role.'
      });
    }

    const normalizedJobOpeningId = (jobOpeningId !== undefined && jobOpeningId !== null && String(jobOpeningId).trim() !== '')
      ? parseInt(jobOpeningId, 10) || null
      : null;

    // jobOpeningId is optional — applications can be submitted without a specific posting
    let jobOpening = null;
    if (normalizedJobOpeningId) {
      jobOpening = await JobOpening.findByPk(normalizedJobOpeningId, {
        include: [{ model: RoleApplication, as: 'applications', where: { status: 'approved' }, required: false }]
      });

      if (!jobOpening) {
        return res.status(404).json({ success: false, message: 'Job opening not found.' });
      }

      if (jobOpening.status !== 'active') {
        return res.status(400).json({ success: false, message: 'This job opening is no longer active.' });
      }

      if (jobOpening.role !== normalizedAppliedRole) {
        return res.status(400).json({
          success: false,
          message: `This job opening is for ${jobOpening.role}, but you are applying for ${normalizedAppliedRole}.`
        });
      }

      if (jobOpening.deadline && new Date(jobOpening.deadline) < new Date()) {
        return res.status(400).json({ success: false, message: 'The deadline for this job opening has passed.' });
      }

      const approvedCount = jobOpening.applications ? jobOpening.applications.length : 0;
      if (approvedCount >= jobOpening.targetCount) {
        return res.status(400).json({ success: false, message: 'This job opening has already been filled.' });
      }
    } else {
      console.log('ℹ️ createRoleApplication: No jobOpeningId provided — open application accepted');
    }
    // --- JOB OPENING VALIDATION END ---

    // Handle file uploads


    // Only process student ID files if they exist
    let studentIdFrontUrl = null;
    let studentIdBackUrl = null;

    if (req.files?.['studentIdFront']?.[0]) {
      studentIdFrontUrl = handleFileUpload(req.files['studentIdFront'][0], 'student-ids');
    }

    if (req.files?.['studentIdBack']?.[0]) {
      studentIdBackUrl = handleFileUpload(req.files['studentIdBack'][0], 'student-ids');
    }



    if (!motivationLetterUrl && (!reason || reason.trim().length < 50)) {
      console.log('❌ Missing motivation (neither typed >=50 chars nor uploaded letter)');
      return res.status(400).json({
        success: false,
        message: 'Please provide a motivation of at least 50 characters, or upload a motivation letter.'
      });
    }

    // Handle referees (validate and standardize) - MUST be before draft check
    let parsedReferees = [];
    if (referees) {
      try {
        const raw = typeof referees === 'string' ? JSON.parse(referees) : referees;
        if (!Array.isArray(raw)) {
          return res.status(400).json({ success: false, message: 'Referees must be an array' });
        }

        parsedReferees = raw.map(r => {
          const phone = r.phone || r.contact;
          const normalized = normalizeKenyanPhone(phone);
          if (!normalized) {
            console.log('❌ createRoleApplication: Invalid referee phone:', phone);
            throw new Error(`Invalid phone number for referee ${r.name || ''}: ${phone}. Use 01... or 07... (10 digits) or +254... (13 digits).`);
          }
          return {
            name: String(r.name || '').trim(),
            contact: normalized
          };
        });

        if (parsedReferees.length < 2) {
          return res.status(400).json({ success: false, message: 'Please provide at least 2 referees.' });
        }
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message || 'Invalid referees format'
        });
      }
    } else {
      console.log('❌ Referees missing');
      return res.status(400).json({ success: false, message: 'Referee details are required.' });
    }

    // Check if there's an existing draft to update
    const existingDraft = await RoleApplication.findOne({
      where: {
        userId,
        appliedRole: normalizedAppliedRole,
        status: 'draft'
      },
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'businessName']
      }]
    });

    const parseSupportingDocs = (docs) => {
      if (!docs) return [];
      if (Array.isArray(docs)) return docs;
      if (typeof docs === 'string') {
        try { return JSON.parse(docs); } catch { return []; }
      }
      return [];
    };

    const normalizedPhone = (phoneNumber && (normalizeKenyanPhone(phoneNumber) || String(phoneNumber).trim())) || user.phone || null;
    const normalizedEmail = (emailAddress && String(emailAddress).trim().toLowerCase()) || user.email || null;

    let application;
    if (existingDraft) {
      // Update existing draft to pending
      await existingDraft.update({
        reason: reason ? reason.trim() : null,
        university: university || null,
        studentId: studentId || null,
        jobOpeningId: normalizedJobOpeningId,
        studentIdFrontUrl,
        studentIdBackUrl,
        referees: parsedReferees,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        status: 'pending',
        // Framework fields
        fullName: fullName || user.name || null,
        phoneNumber: normalizedPhone,
        emailAddress: normalizedEmail,
        currentLocation: currentLocation || null,
        education: education || null,
        experience: experience || null,
        skills: skills || null,
        availability: availability || null,
        expectedRemuneration: expectedRemuneration || null,
        motivationLetterUrl: motivationLetterUrl || null,
        cvUrl: cvUrl || null,
        supportingDocuments: parseSupportingDocs(supportingDocuments)
      });

      await user.update({ applicationStatus: 'pending' });
      application = existingDraft;
    } else {
      application = await RoleApplication.create({
        userId,
        appliedRole: normalizedAppliedRole,
        reason: reason ? reason.trim() : null,
        university: university || null,
        studentId: studentId || null,
        jobOpeningId: normalizedJobOpeningId,
        studentIdFrontUrl,
        studentIdBackUrl,
        referees: parsedReferees,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        status: 'pending',
        // Framework fields
        fullName: fullName || user.name || null,
        phoneNumber: normalizedPhone,
        emailAddress: normalizedEmail,
        currentLocation: currentLocation || null,
        education: education || null,
        experience: experience || null,
        skills: skills || null,
        availability: availability || null,
        expectedRemuneration: expectedRemuneration || null,
        motivationLetterUrl: motivationLetterUrl || null,
        cvUrl: cvUrl || null,
        supportingDocuments: parseSupportingDocs(supportingDocuments)
      });

      await user.update({ applicationStatus: 'pending' });
    }

    // --- NOTIFICATION START ---
    try {
      const roleName = appliedRole.charAt(0).toUpperCase() + appliedRole.slice(1).replace(/_/g, ' ');
      const applicantDisplayName = application.fullName || user?.name || 'A user';

      // Notify all Super Admins in-app (with real-time Socket.IO emission)
      const superAdmins = await User.findAll({
        where: {
          role: { [Op.in]: ['superadmin', 'super_admin'] }
        },
        attributes: ['id']
      });

      if (superAdmins && superAdmins.length > 0) {
        await Promise.all(superAdmins.map(admin =>
          createNotification(
            admin.id,
            'New Role Application',
            `${applicantDisplayName} has applied for the ${roleName} role and is awaiting review.`,
            'info'
          ).catch(() => {})
        ));
        console.log(`[Notification] Notified ${superAdmins.length} Super Admins about new application from ${userId}`);
      }

      // Notify the applicant via Email, SMS, WhatsApp, and In-App
      await notifyRoleApplicationSubmitted(application, user, jobOpening);
    } catch (notifErr) {
      console.error('[Notification] Error sending submission notifications:', notifErr);
      // Don't fail the request if notification fails
    }
    // --- NOTIFICATION END ---

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      data: application
    });
  } catch (error) {
    console.error('Error creating role application:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to submit application',
      error: error.message
    });
  }
};

const getRoleApplications = async (req, res) => {
  try {
    console.log('getRoleApplications called with query:', req.query);
    const { status = 'pending', role } = req.query; // Default to 'pending' status if not specified

    // Build the where clause
    const whereClause = {};
    if (status) whereClause.status = status;
    if (role) whereClause.appliedRole = role;

    console.log('Query conditions:', JSON.stringify(whereClause, null, 2));

    // First, check if there are any role applications in the database
    const count = await RoleApplication.count();
    console.log(`Total role applications in database: ${count}`);

    if (count === 0) {
      console.log('No role applications found in the database');
      return res.json({
        success: true,
        data: []
      });
    }

    // Find all role applications with associated user and reviewer data
    const applications = await RoleApplication.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'phone', 'role', 'businessName']
        },
        {
          model: User,
          as: 'reviewer',
          attributes: ['id', 'name', 'email']
        },
        {
          model: JobOpening,
          as: 'jobOpening',
          attributes: ['id', 'title', 'role']
        }
      ],
      order: [['createdAt', 'DESC']],
      raw: false
    });

    console.log(`Found ${applications.length} applications`);

    // Convert to plain objects to handle nested data and include document URLs
    const formattedResults = applications.map(app => {
      const appData = app.get({ plain: true });
      return {
        ...appData,
        // Map database fields to frontend fields
        nationalIdFront: appData.nationalIdFrontUrl,
        nationalIdBack: appData.nationalIdBackUrl,
        studentIdFront: appData.studentIdFrontUrl,
        studentIdBack: appData.studentIdBackUrl,
        // Keep the original URL fields as well
        nationalIdFrontUrl: appData.nationalIdFrontUrl,
        nationalIdBackUrl: appData.nationalIdBackUrl,
        studentIdFrontUrl: appData.studentIdFrontUrl,
        studentIdBackUrl: appData.studentIdBackUrl,
        referees: appData.referees || [],
        user: app.user ? app.user.get({ plain: true }) : null,
        reviewer: app.reviewer ? app.reviewer.get({ plain: true }) : null
      };
    });

    console.log('Formatted results:', JSON.stringify(formattedResults, null, 2));

    res.json({
      success: true,
      data: formattedResults
    });
  } catch (error) {
    console.error('Error in getRoleApplications:', error);
    console.error('Error stack:', error.stack);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch applications',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};
/**
 * Provision a new User account (or link an existing matching User) when an
 * unlinked/guest RoleApplication is approved. Returns the linked/created User
 * and initial login credentials when a new account was created.
 */
const provisionOrLinkGuestUserOnApproval = async (application) => {
  const cleanEmailInput = (val) => {
    if (!val) return null;
    const s = String(val).trim().toLowerCase();
    if (!s || s.startsWith('noemail_') || s.includes('@placeholder.local') || s.includes('@comrades360.placeholder')) {
      return null;
    }
    return isValidEmail(s) ? s : null;
  };
  const cleanPhoneInput = (val) => {
    if (!val) return null;
    const s = String(val).trim();
    if (!s || s.startsWith('nophone_') || s.startsWith('placeholder-')) {
      return null;
    }
    return normalizeKenyanPhone(s) || s;
  };

  const cleanEmail = cleanEmailInput(application.emailAddress) || cleanEmailInput(application.guestEmail);
  const cleanPhone = cleanPhoneInput(application.phoneNumber) || cleanPhoneInput(application.guestPhone);
  const displayName = (application.fullName || application.guestName || (cleanEmail ? cleanEmail.split('@')[0] : cleanPhone) || 'New User').trim();

  if (!cleanEmail && !cleanPhone) {
    return { user: null, loginCredentials: null };
  }

  // Check if an account already exists with this email or phone
  const lookupConditions = [];
  if (cleanEmail) {
    lookupConditions.push({ email: cleanEmail });
  }
  if (cleanPhone) {
    const phoneVariants = getKenyanPhoneVariants(cleanPhone);
    if (phoneVariants.length > 0) {
      lookupConditions.push({ phone: { [Op.in]: phoneVariants } });
    }
  }

  const existingUser = lookupConditions.length > 0
    ? await User.findOne({ where: { [Op.or]: lookupConditions } })
    : null;

  if (existingUser) {
    let currentRoles = existingUser.roles || ['customer'];
    if (!Array.isArray(currentRoles)) {
      currentRoles = [existingUser.role || 'customer'];
    }
    existingUser.roles = [...new Set([...currentRoles, application.appliedRole])];
    existingUser.role = application.appliedRole;
    existingUser.applicationStatus = 'approved';
    existingUser.isVerified = true;
    if (cleanEmail && existingUser.email === cleanEmail) existingUser.emailVerified = true;
    if (cleanPhone) existingUser.phoneVerified = true;
    await existingUser.save();

    application.userId = existingUser.id;
    await application.save();

    const identifier = cleanEmail || (!String(existingUser.email || '').includes('@placeholder.local') ? existingUser.email : cleanPhone) || existingUser.phone;
    return {
      user: existingUser,
      loginCredentials: {
        isNewAccount: false,
        linkedExistingAccount: true,
        loginIdentifier: identifier,
        email: cleanEmail,
        phone: cleanPhone
      }
    };
  }

  // Create a brand new user account with initial temporary password
  const tempPassword = crypto.randomBytes(4).toString('hex'); // 8-char initial password
  const hashedPassword = await bcrypt.hash(tempPassword, 10);
  const publicId = uuidv4();
  const referralCode = await generateUniqueReferralCode();

  const emailValue = cleanEmail || `noemail_${publicId}@placeholder.local`;
  const phoneValue = cleanPhone || `nophone_${publicId}`;

  const createdUser = await User.create({
    name: displayName,
    email: emailValue,
    phone: phoneValue,
    password: hashedPassword,
    role: application.appliedRole,
    roles: [application.appliedRole],
    publicId,
    referralCode,
    applicationStatus: 'approved',
    isVerified: true,
    emailVerified: !!cleanEmail,
    phoneVerified: !!cleanPhone,
    mustChangePassword: true
  });

  application.userId = createdUser.id;
  await application.save();

  return {
    user: createdUser,
    loginCredentials: {
      isNewAccount: true,
      linkedExistingAccount: false,
      loginIdentifier: cleanEmail || cleanPhone,
      email: cleanEmail,
      phone: cleanPhone,
      tempPassword
    }
  };
};

const updateRoleApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminNotes, adminId } = req.body;

    // Validate status
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be one of: approved, rejected, pending'
      });
    }

    // Find the application along with user & job opening context
    const application = await RoleApplication.findByPk(id, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'phone', 'role', 'roles', 'businessName']
        },
        {
          model: JobOpening,
          as: 'jobOpening',
          attributes: ['id', 'title', 'role']
        }
      ]
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Application not found'
      });
    }

    // Update application status
    const parsedAdminId = Number(adminId);
    const resolvedReviewerId = (Number.isInteger(parsedAdminId) && parsedAdminId > 0)
      ? parsedAdminId
      : (req.user?.id || null);

    application.status = status;
    application.adminNotes = adminNotes;
    application.reviewedBy = resolvedReviewerId;
    application.reviewedAt = new Date();

    await application.save();

    // Update user role / application status (or create an account for approved guest applicants)
    let applicantUser = null;
    let loginCredentials = null;
    if (application.userId) {
      applicantUser = await User.findByPk(application.userId);
      if (applicantUser) {
        if (status === 'approved') {
          let currentRoles = applicantUser.roles || ['customer'];
          if (!Array.isArray(currentRoles)) {
            currentRoles = [applicantUser.role || 'customer'];
          }

          const updatedRoles = [...new Set([...currentRoles, application.appliedRole])];

          applicantUser.roles = updatedRoles;
          applicantUser.role = application.appliedRole;
          applicantUser.applicationStatus = 'approved';
          applicantUser.isVerified = true;
          await applicantUser.save();
        } else if (status === 'rejected') {
          applicantUser.applicationStatus = 'rejected';
          await applicantUser.save();
        }
      }
    } else if (status === 'approved') {
      const provisioned = await provisionOrLinkGuestUserOnApproval(application);
      applicantUser = provisioned.user;
      loginCredentials = provisioned.loginCredentials;
    }

    // --- NOTIFICATION START (Email, SMS, WhatsApp, + In-App for registered/newly created users) ---
    try {
      if (status === 'approved' || status === 'rejected' || (status === 'pending' && adminNotes && String(adminNotes).trim())) {
        await notifyRoleApplicationStatusUpdate(
          application,
          applicantUser || application.user || null,
          status,
          adminNotes,
          application.jobOpening || null,
          loginCredentials
        );
        console.log(`[Notification] Dispatched multi-channel status update (${status}) for application #${application.id} (userId=${application.userId || 'GUEST'}, newAccount=${Boolean(loginCredentials?.isNewAccount)})`);
      }
    } catch (notifErr) {
      console.error('[Notification] Error sending status update notification:', notifErr);
    }
    // --- NOTIFICATION END ---

    res.json({
      success: true,
      message: loginCredentials?.isNewAccount
        ? 'Application approved, user account created, and initial login details sent'
        : 'Application status updated',
      accountCreated: Boolean(loginCredentials?.isNewAccount),
      data: application
    });
  } catch (error) {
    console.error('Error updating application status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update application status',
      error: error.message
    });
  }
};

const getUserDraft = async (req, res) => {
  try {
    const { userId } = req.params;
    const { appliedRole } = req.query;

    const draft = await RoleApplication.findOne({
      where: {
        userId,
        appliedRole: appliedRole || 'seller',
        status: 'draft'
      }
    });

    res.json({
      success: true,
      data: draft
    });
  } catch (error) {
    console.error('Error fetching user draft:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch draft',
      error: error.message
    });
  }
};

const getUserRoleApplications = async (req, res) => {
  try {
    const { userId } = req.params;

    const applications = await RoleApplication.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: User,
          as: 'reviewer',
          attributes: ['id', 'name', 'email']
        },
        {
          model: JobOpening,
          as: 'jobOpening',
          attributes: ['id', 'title', 'role']
        }
      ]
    });

    // Convert to plain objects and map document fields for frontend compatibility
    const formattedResults = applications.map(app => {
      const appData = app.get({ plain: true });
      return {
        ...appData,
        // Map database fields to frontend fields
        nationalIdFront: appData.nationalIdFrontUrl,
        nationalIdBack: appData.nationalIdBackUrl,
        studentIdFront: appData.studentIdFrontUrl,
        studentIdBack: appData.studentIdBackUrl,
        // Keep the original URL fields as well
        nationalIdFrontUrl: appData.nationalIdFrontUrl,
        nationalIdBackUrl: appData.nationalIdBackUrl,
        studentIdFrontUrl: appData.studentIdFrontUrl,
        studentIdBackUrl: appData.studentIdBackUrl,
        referees: appData.referees || [],
        reviewer: app.reviewer ? app.reviewer.get({ plain: true }) : null
      };
    });

    res.json({
      success: true,
      data: formattedResults
    });
  } catch (error) {
    console.error('Error fetching user role applications:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch applications',
      error: error.message
    });
  }
};

const getRoleApplicationById = async (req, res) => {
  try {
    const { id } = req.params;

    const application = await RoleApplication.findByPk(id, {
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'phone', 'role', 'businessName']
        },
        {
          model: User,
          as: 'reviewer',
          attributes: ['id', 'name', 'email']
        },
        {
          model: JobOpening,
          as: 'jobOpening',
          attributes: ['id', 'title', 'role']
        }
      ]
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Role application not found'
      });
    }

    const appData = application.get({ plain: true });

    res.json({
      success: true,
      data: {
        ...appData,
        // Map database fields to frontend fields
        nationalIdFront: appData.nationalIdFrontUrl,
        nationalIdBack: appData.nationalIdBackUrl,
        studentIdFront: appData.studentIdFrontUrl,
        studentIdBack: appData.studentIdBackUrl,
        // Keep the original URL fields as well
        nationalIdFrontUrl: appData.nationalIdFrontUrl,
        nationalIdBackUrl: appData.nationalIdBackUrl,
        studentIdFrontUrl: appData.studentIdFrontUrl,
        studentIdBackUrl: appData.studentIdBackUrl,
        referees: appData.referees || [],
        user: application.user ? application.user.get({ plain: true }) : null,
        reviewer: application.reviewer ? application.reviewer.get({ plain: true }) : null
      }
    });
  } catch (error) {
    console.error('Error fetching role application:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch role application',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

// ─── Guest (unauthenticated) application ─────────────────────────────────────
const createGuestRoleApplication = async (req, res) => {
  try {
    const {
      guestName, guestEmail, guestPhone,
      appliedRole, reason, university, studentId,
      referees, jobOpeningId, motivationLetterUrl,
      fullName, phoneNumber, emailAddress, currentLocation,
      education, experience, skills,
      availability, expectedRemuneration,
      cvUrl, supportingDocuments
    } = req.body;

    // Basic validation
    if (!guestName || !guestEmail || !guestPhone || !appliedRole) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email, phone, and applied role are required.'
      });
    }

    if (!motivationLetterUrl && (!reason || reason.trim().length < 50)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a motivation of at least 50 characters, or upload a motivation letter.'
      });
    }

    const normalizedAppliedRole = normalizeRoleSlug(appliedRole, 'seller');

    const normalizedJobOpeningId = (jobOpeningId !== undefined && jobOpeningId !== null && String(jobOpeningId).trim() !== '')
      ? parseInt(jobOpeningId, 10) || null
      : null;

    // Validate job opening — optional, only validate if provided
    let jobOpening = null;
    if (normalizedJobOpeningId) {
      jobOpening = await JobOpening.findByPk(normalizedJobOpeningId, {
        include: [{ model: RoleApplication, as: 'applications', where: { status: 'approved' }, required: false }]
      });

      if (!jobOpening) {
        return res.status(404).json({ success: false, message: 'Job opening not found.' });
      }
      if (jobOpening.status !== 'active') {
        return res.status(400).json({ success: false, message: 'This job opening is no longer active.' });
      }
      if (jobOpening.role !== normalizedAppliedRole) {
        return res.status(400).json({
          success: false,
          message: `This job opening is for ${jobOpening.role}, but you are applying for ${normalizedAppliedRole}.`
        });
      }
      if (jobOpening.deadline && new Date(jobOpening.deadline) < new Date()) {
        return res.status(400).json({ success: false, message: 'The deadline for this job opening has passed.' });
      }
      const approvedCount = jobOpening.applications ? jobOpening.applications.length : 0;
      if (approvedCount >= jobOpening.targetCount) {
        return res.status(400).json({ success: false, message: 'This job opening has already been filled.' });
      }
    } else {
      console.log('ℹ️ createGuestRoleApplication: No jobOpeningId — open application accepted');
    }

    // Parse referees
    let parsedReferees = [];
    if (referees) {
      try {
        const raw = typeof referees === 'string' ? JSON.parse(referees) : referees;
        if (!Array.isArray(raw)) {
          return res.status(400).json({ success: false, message: 'Referees must be an array.' });
        }
        parsedReferees = raw.map(r => {
          const phone = r.phone || r.contact;
          const normalized = normalizeKenyanPhone(phone);
          if (!normalized) {
            throw new Error(`Invalid phone number for referee ${r.name || ''}: ${phone}.`);
          }
          return { name: String(r.name || '').trim(), contact: normalized };
        });
        if (parsedReferees.length < 2) {
          return res.status(400).json({ success: false, message: 'Please provide at least 2 referees.' });
        }
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message || 'Invalid referees format.' });
      }
    } else {
      return res.status(400).json({ success: false, message: 'Referee details are required.' });
    }

    // Handle file uploads
    let studentIdFrontUrl = null;
    let studentIdBackUrl = null;
    if (req.files?.['studentIdFront']?.[0]) {
      studentIdFrontUrl = handleFileUpload(req.files['studentIdFront'][0], 'student-ids');
    }
    if (req.files?.['studentIdBack']?.[0]) {
      studentIdBackUrl = handleFileUpload(req.files['studentIdBack'][0], 'student-ids');
    }

    let parsedGuestDocs = [];
    if (supportingDocuments) {
      if (Array.isArray(supportingDocuments)) parsedGuestDocs = supportingDocuments;
      else if (typeof supportingDocuments === 'string') {
        try { parsedGuestDocs = JSON.parse(supportingDocuments); } catch { parsedGuestDocs = []; }
      }
    }

    const normalizedGuestPhone = normalizeKenyanPhone(phoneNumber || guestPhone) || (phoneNumber || guestPhone).trim();
    const normalizedGuestEmail = (emailAddress || guestEmail).trim().toLowerCase();

    const application = await RoleApplication.create({
      userId: null,           // guest — no account
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim().toLowerCase(),
      guestPhone: normalizeKenyanPhone(guestPhone) || guestPhone.trim(),
      appliedRole: normalizedAppliedRole,
      reason: reason ? reason.trim() : null,
      university: university || null,
      studentId: studentId || null,
      studentIdFrontUrl,
      studentIdBackUrl,
      referees: parsedReferees,
      jobOpeningId: normalizedJobOpeningId,
      status: 'pending',
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      // Framework fields
      fullName: fullName || guestName.trim(),
      phoneNumber: normalizedGuestPhone,
      emailAddress: normalizedGuestEmail,
      currentLocation: currentLocation || null,
      education: education || null,
      experience: experience || null,
      skills: skills || null,
      availability: availability || null,
      expectedRemuneration: expectedRemuneration || null,
      motivationLetterUrl: motivationLetterUrl || null,
      cvUrl: cvUrl || null,
      supportingDocuments: parsedGuestDocs
    });

    // --- NOTIFICATION START ---
    try {
      const roleName = normalizedAppliedRole.charAt(0).toUpperCase() + normalizedAppliedRole.slice(1).replace(/_/g, ' ');
      const guestDisplayName = application.fullName || application.guestName || 'A guest applicant';

      // Notify Super Admins in-app
      const superAdmins = await User.findAll({
        where: { role: { [Op.in]: ['superadmin', 'super_admin'] } },
        attributes: ['id']
      });
      if (superAdmins && superAdmins.length > 0) {
        await Promise.all(superAdmins.map(admin =>
          createNotification(
            admin.id,
            'New Guest Role Application',
            `${guestDisplayName} (Guest) applied for the ${roleName} role and is awaiting review.`,
            'info'
          ).catch(() => {})
        ));
      }

      // Notify the guest applicant via Email, SMS, and WhatsApp
      await notifyRoleApplicationSubmitted(application, null, jobOpening);
    } catch (notifErr) {
      console.error('[Notification] Error sending guest submission notifications:', notifErr);
    }
    // --- NOTIFICATION END ---

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully! Our team will be in touch shortly.',
      data: { id: application.id }
    });
  } catch (error) {
    console.error('Error submitting guest role application:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to submit application. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Export all controller functions
module.exports = {
  saveDraftApplication,
  createRoleApplication,
  createGuestRoleApplication,
  getRoleApplications,
  getRoleApplicationById,
  updateRoleApplicationStatus,
  getUserRoleApplications,
  getUserDraft
};
