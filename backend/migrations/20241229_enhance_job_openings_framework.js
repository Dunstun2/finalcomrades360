'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('JobOpening', 'jobDescription', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'What the person will be doing'
    });

    await queryInterface.addColumn('JobOpening', 'responsibilities', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Specific duties and expectations (JSON array)'
    });

    await queryInterface.addColumn('JobOpening', 'qualifications', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Academic or professional requirements'
    });

    await queryInterface.addColumn('JobOpening', 'skillsRequired', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Communication, computer skills, marketing, etc.'
    });

    await queryInterface.addColumn('JobOpening', 'experienceRequired', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Whether experience is required or not'
    });

    await queryInterface.addColumn('JobOpening', 'workingLocation', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Where the job will be performed'
    });

    await queryInterface.addColumn('JobOpening', 'workingHours', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Full-time, part-time, shifts or flexible'
    });

    await queryInterface.addColumn('JobOpening', 'employmentType', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Permanent, contract, casual, internship or commission-based'
    });

    await queryInterface.addColumn('JobOpening', 'remuneration', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Salary, wages, commission or allowances details'
    });

    await queryInterface.addColumn('JobOpening', 'benefits', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Transport, meals, bonuses, training or other benefits'
    });

    await queryInterface.addColumn('JobOpening', 'reportingStructure', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Who the employee reports to'
    });

    await queryInterface.addColumn('JobOpening', 'applicationProcedure', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'How and where to apply'
    });

    await queryInterface.addColumn('JobOpening', 'selectionProcess', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Interview, assessment or practical test'
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('JobOpening', 'jobDescription');
    await queryInterface.removeColumn('JobOpening', 'responsibilities');
    await queryInterface.removeColumn('JobOpening', 'qualifications');
    await queryInterface.removeColumn('JobOpening', 'skillsRequired');
    await queryInterface.removeColumn('JobOpening', 'experienceRequired');
    await queryInterface.removeColumn('JobOpening', 'workingLocation');
    await queryInterface.removeColumn('JobOpening', 'workingHours');
    await queryInterface.removeColumn('JobOpening', 'employmentType');
    await queryInterface.removeColumn('JobOpening', 'remuneration');
    await queryInterface.removeColumn('JobOpening', 'benefits');
    await queryInterface.removeColumn('JobOpening', 'reportingStructure');
    await queryInterface.removeColumn('JobOpening', 'applicationProcedure');
    await queryInterface.removeColumn('JobOpening', 'selectionProcess');
  }
};
