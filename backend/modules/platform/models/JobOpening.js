const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const JobOpening = sequelize.define("JobOpening", {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        role: {
            type: DataTypes.ENUM('seller', 'marketer', 'delivery_agent', 'service_provider'),
            allowNull: false
        },
        title: {
            type: DataTypes.STRING,
            allowNull: false
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: false,
            comment: 'Legacy field - short summary'
        },
        imageUrl: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: '',
            comment: 'URL of job opening cover image (required)'
        },
        // Framework fields
        jobDescription: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'What the person will be doing'
        },
        responsibilities: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'JSON array of specific duties and expectations'
        },
        requirements: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'General requirements text'
        },
        qualifications: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Academic or professional requirements'
        },
        skillsRequired: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Communication, computer skills, marketing, etc.'
        },
        experienceRequired: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Whether experience is required or not'
        },
        workingLocation: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Where the job will be performed'
        },
        workingHours: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Full-time, part-time, shifts or flexible'
        },
        employmentType: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Permanent, contract, casual, internship or commission-based'
        },
        remuneration: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Salary, wages, commission or allowances details'
        },
        benefits: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Transport, meals, bonuses, training or other benefits'
        },
        reportingStructure: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Who the employee reports to'
        },
        applicationProcedure: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'How and where to apply'
        },
        selectionProcess: {
            type: DataTypes.TEXT,
            allowNull: true,
            comment: 'Interview, assessment or practical test'
        },
        contractDocumentUrl: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'URL of downloadable contract document uploaded by admin'
        },
        contractDocumentName: {
            type: DataTypes.STRING,
            allowNull: true,
            comment: 'Original display filename of contract document'
        },
        targetCount: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 1
        },
        status: {
            type: DataTypes.ENUM('draft', 'active', 'closed', 'filled'),
            defaultValue: 'active'
        },
        deadline: {
            type: DataTypes.DATE,
            allowNull: true
        },
        createdBy: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'User',
                key: 'id'
            }
        }
    }, {
        freezeTableName: true,
        tableName: 'JobOpening',
        timestamps: true,
        paranoid: true // Soft deletes
    });

    JobOpening.associate = (models) => {
        JobOpening.hasMany(models.RoleApplication, {
            foreignKey: 'jobOpeningId',
            as: 'applications'
        });
        JobOpening.belongsTo(models.User, {
            foreignKey: 'createdBy',
            as: 'creator'
        });
    };

    return JobOpening;
};
