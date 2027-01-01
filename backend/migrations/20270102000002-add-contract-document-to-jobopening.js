'use strict';

/**
 * Migration: Add contractDocumentUrl and contractDocumentName to JobOpening.
 * Allows admins to attach a downloadable contract/terms document to any job opening.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const safeAdd = async (column, definition) => {
      const cols = await queryInterface.describeTable('JobOpening');
      if (cols[column]) {
        console.log(`  - Skipped JobOpening.${column} (already exists)`);
        return;
      }
      await queryInterface.addColumn('JobOpening', column, definition);
      console.log(`  ✓ Added JobOpening.${column}`);
    };

    await safeAdd('contractDocumentUrl', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'URL of downloadable contract/terms document uploaded by admin'
    });
    await safeAdd('contractDocumentName', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: 'Original filename of uploaded contract document'
    });
  },

  down: async (queryInterface) => {
    const cols = await queryInterface.describeTable('JobOpening').catch(() => ({}));
    if (cols.contractDocumentUrl) {
      await queryInterface.removeColumn('JobOpening', 'contractDocumentUrl');
    }
    if (cols.contractDocumentName) {
      await queryInterface.removeColumn('JobOpening', 'contractDocumentName');
    }
  }
};
