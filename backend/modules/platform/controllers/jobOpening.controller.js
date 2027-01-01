const { JobOpening, RoleApplication, User, sequelize } = require('../../../database/models.registry');
const { Op } = require('sequelize');

const createJobOpening = async (req, res) => {
    try {
        const {
            role, title, description, imageUrl,
            // Framework fields
            jobDescription, responsibilities, requirements, qualifications,
            skillsRequired, experienceRequired, workingLocation, workingHours,
            employmentType, remuneration, benefits, reportingStructure,
            applicationProcedure, selectionProcess,
            targetCount, deadline
        } = req.body;

        if (!role || !title || !description || !targetCount) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields: role, title, description, and targetCount are required.'
            });
        }

        if (!imageUrl) {
            return res.status(400).json({
                success: false,
                message: 'Cover image is required. Please upload an image.'
            });
        }

        const parsedTargetCount = parseInt(targetCount, 10);
        if (!Number.isFinite(parsedTargetCount) || parsedTargetCount < 1) {
            return res.status(400).json({
                success: false,
                message: 'Number of positions must be at least 1.'
            });
        }

        const parsedDeadline = (deadline && String(deadline).trim() !== '' && !isNaN(new Date(deadline).getTime()))
            ? new Date(deadline)
            : null;

        const normalizedResponsibilities = responsibilities == null
            ? null
            : (typeof responsibilities === 'string' ? responsibilities : JSON.stringify(responsibilities));

        const jobOpening = await JobOpening.create({
            role,
            title: String(title).trim(),
            description: String(description).trim(),
            imageUrl,
            jobDescription: jobDescription || null,
            responsibilities: normalizedResponsibilities,
            requirements: requirements || null,
            qualifications: qualifications || null,
            skillsRequired: skillsRequired || null,
            experienceRequired: experienceRequired || null,
            workingLocation: workingLocation || null,
            workingHours: workingHours || null,
            employmentType: employmentType || null,
            remuneration: remuneration || null,
            benefits: benefits || null,
            reportingStructure: reportingStructure || null,
            applicationProcedure: applicationProcedure || null,
            selectionProcess: selectionProcess || null,
            targetCount: parsedTargetCount,
            deadline: parsedDeadline,
            createdBy: req.user?.id || null, // Get from authenticated user
            status: 'active'
        });

        res.status(201).json({
            success: true,
            message: 'Job opening created successfully',
            data: jobOpening
        });
    } catch (error) {
        console.error('Error creating job opening:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create job opening',
            error: error.message
        });
    }
};

const getJobOpenings = async (req, res) => {
    try {
        const { status, role } = req.query;
        const whereClause = {};
        if (status) whereClause.status = status;
        if (role) whereClause.role = role;

        console.log('[DEBUG] Fetching job openings with where:', whereClause);

        const openings = await JobOpening.findAll({
            where: whereClause,
            include: [
                {
                    model: RoleApplication,
                    as: 'applications',
                    attributes: ['id', 'status'],
                    required: false
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        console.log(`[DEBUG] Found ${openings.length} openings`);

        // Add applicant counts (approved vs total)
        const formattedOpenings = openings.map(opening => {
            const plain = opening.get({ plain: true });
            const applications = plain.applications || [];
            plain.approvedCount = applications.filter(app => app.status === 'approved').length;
            plain.totalApplications = applications.length;
            return plain;
        });

        res.json({
            success: true,
            data: formattedOpenings
        });
    } catch (error) {
        console.error('Error fetching job openings:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch job openings',
            error: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
};

const updateJobOpening = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            title, description, imageUrl,
            // Framework fields
            jobDescription, responsibilities, requirements, qualifications,
            skillsRequired, experienceRequired, workingLocation, workingHours,
            employmentType, remuneration, benefits, reportingStructure,
            applicationProcedure, selectionProcess,
            targetCount, deadline, status
        } = req.body;

        console.log('[DEBUG] Updating job opening:', id, 'with imageUrl:', imageUrl);

        const jobOpening = await JobOpening.findByPk(id);
        if (!jobOpening) {
            return res.status(404).json({ success: false, message: 'Job opening not found' });
        }

        const parsedDeadline = deadline === undefined
            ? jobOpening.deadline
            : (deadline && String(deadline).trim() !== '' && !isNaN(new Date(deadline).getTime()) ? new Date(deadline) : null);

        const parsedTargetCount = targetCount !== undefined && targetCount !== ''
            ? (parseInt(targetCount, 10) || jobOpening.targetCount)
            : jobOpening.targetCount;

        const normalizedResponsibilities = responsibilities === undefined
            ? jobOpening.responsibilities
            : (responsibilities == null ? null : (typeof responsibilities === 'string' ? responsibilities : JSON.stringify(responsibilities)));

        await jobOpening.update({
            title: title || jobOpening.title,
            description: description || jobOpening.description,
            imageUrl: imageUrl !== undefined ? imageUrl : jobOpening.imageUrl,
            jobDescription: jobDescription !== undefined ? jobDescription : jobOpening.jobDescription,
            responsibilities: normalizedResponsibilities,
            requirements: requirements !== undefined ? requirements : jobOpening.requirements,
            qualifications: qualifications !== undefined ? qualifications : jobOpening.qualifications,
            skillsRequired: skillsRequired !== undefined ? skillsRequired : jobOpening.skillsRequired,
            experienceRequired: experienceRequired !== undefined ? experienceRequired : jobOpening.experienceRequired,
            workingLocation: workingLocation !== undefined ? workingLocation : jobOpening.workingLocation,
            workingHours: workingHours !== undefined ? workingHours : jobOpening.workingHours,
            employmentType: employmentType !== undefined ? employmentType : jobOpening.employmentType,
            remuneration: remuneration !== undefined ? remuneration : jobOpening.remuneration,
            benefits: benefits !== undefined ? benefits : jobOpening.benefits,
            reportingStructure: reportingStructure !== undefined ? reportingStructure : jobOpening.reportingStructure,
            applicationProcedure: applicationProcedure !== undefined ? applicationProcedure : jobOpening.applicationProcedure,
            selectionProcess: selectionProcess !== undefined ? selectionProcess : jobOpening.selectionProcess,
            targetCount: parsedTargetCount,
            deadline: parsedDeadline,
            status: status || jobOpening.status
        });

        console.log('[DEBUG] Job opening updated. New imageUrl:', jobOpening.imageUrl);

        res.json({
            success: true,
            message: 'Job opening updated successfully',
            data: jobOpening
        });
    } catch (error) {
        console.error('Error updating job opening:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update job opening',
            error: error.message
        });
    }
};

const deleteJobOpening = async (req, res) => {
    try {
        const { id } = req.params;
        const jobOpening = await JobOpening.findByPk(id);

        if (!jobOpening) {
            return res.status(404).json({ success: false, message: 'Job opening not found' });
        }

        // Check if there are applications
        const applicationCount = await RoleApplication.count({ where: { jobOpeningId: id } });
        if (applicationCount > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete job opening with existing applications. Consider closing it instead.'
            });
        }

        await jobOpening.destroy();
        res.json({ success: true, message: 'Job opening deleted successfully' });
    } catch (error) {
        console.error('Error deleting job opening:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete job opening',
            error: error.message
        });
    }
};

module.exports = {
    createJobOpening,
    getJobOpenings,
    updateJobOpening,
    deleteJobOpening
};
