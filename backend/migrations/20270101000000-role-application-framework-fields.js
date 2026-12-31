'use strict';

/**
 * Migration: Role Application Framework Fields
 *
 * Adds the new framework fields to the RoleApplication table that were
 * introduced during the role application feature improvements session:
 *
 * Personal:    fullName, phoneNumber, emailAddress, currentLocation
 * Qualifications: education, experience, skills
 * Application: availability, expectedRemuneration, motivationLetterUrl, cvUrl
 * Documents:   supportingDocuments (JSON)
 *
 * Also adds guestName, guestEmail, guestPhone for guest (unauthenticated)
 * submissions if they don't already exist.
 *
 * Safe to run on production MySQL — uses addColumn with IF NOT EXISTS guard
 * via try/catch per column so a partial previous run doesn't block the rest.
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const transaction = await queryInterface.sequelize.transaction();

    const safeAdd = async (table, column, definition) => {
      try {
        await queryInterface.addColumn(table, column, definition, { transaction });
        console.log(`  ✓ Added ${table}.${column}`);
      } catch (err) {
        if (err.message && (err.message.includes('Duplicate column') || err.message.includes('already exists'))) {
          console.log(`  - Skipped ${table}.${column} (already exists)`);
        } else {
          throw err;
        }
      }
    };

    try {
      // ── Guest fields ───────────────────────────────────────────────────────
      await safeAdd('RoleApplication', 'guestName', {
        type: Sequelize.STRING,
        allowNull: true,
        after: 'userId'
      });
      await safeAdd('RoleApplication', 'guestEmail', {
        type: Sequelize.STRING,
        allowNull: true,
        after: 'guestName'
      });
      await safeAdd('RoleApplication', 'guestPhone', {
        type: Sequelize.STRING,
        allowNull: true,
        after: 'guestEmail'
      });

      // ── Framework: Personal Information ────────────────────────────────────
      await safeAdd('RoleApplication', 'fullName', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Official names of the applicant'
      });
      await safeAdd('RoleApplication', 'phoneNumber', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Active contact number'
      });
      await safeAdd('RoleApplication', 'emailAddress', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Functional email address'
      });
      await safeAdd('RoleApplication', 'currentLocation', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Current town or area'
      });

      // ── Framework: Qualifications ──────────────────────────────────────────
      await safeAdd('RoleApplication', 'education', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Highest academic qualification'
      });
      await safeAdd('RoleApplication', 'experience', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Previous employment or relevant experience'
      });
      await safeAdd('RoleApplication', 'skills', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Relevant abilities for the position'
      });

      // ── Framework: Application Details ────────────────────────────────────
      await safeAdd('RoleApplication', 'availability', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'When they can start working'
      });
      await safeAdd('RoleApplication', 'expectedRemuneration', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'Salary or payment expectations'
      });
      await safeAdd('RoleApplication', 'motivationLetterUrl', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'URL of uploaded motivation letter'
      });
      await safeAdd('RoleApplication', 'cvUrl', {
        type: Sequelize.STRING,
        allowNull: true,
        comment: 'CV document upload URL'
      });
      await safeAdd('RoleApplication', 'supportingDocuments', {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: '[]',
        comment: 'Array of supporting document objects [{name, url, uploadedAt}]'
      });

      // ── Legacy references field (kept for compatibility) ───────────────────
      await safeAdd('RoleApplication', 'references', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Legacy JSON array of referees'
      });

      await transaction.commit();
      console.log('✅ Migration 20270101000000 complete');
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  },

  down: async (queryInterface, Sequelize) => {
    const transaction = await queryInterface.sequelize.transaction();

    const safeDrop = async (table, column) => {
      try {
        await queryInterface.removeColumn(table, column, { transaction });
        console.log(`  ✓ Removed ${table}.${column}`);
      } catch (err) {
        console.log(`  - Skipped removing ${table}.${column}:`, err.message);
      }
    };

    try {
      const cols = [
        'guestName', 'guestEmail', 'guestPhone',
        'fullName', 'phoneNumber', 'emailAddress', 'currentLocation',
        'education', 'experience', 'skills',
        'availability', 'expectedRemuneration', 'motivationLetterUrl', 'cvUrl',
        'supportingDocuments', 'references'
      ];
      for (const col of cols) {
        await safeDrop('RoleApplication', col);
      }
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }
};
