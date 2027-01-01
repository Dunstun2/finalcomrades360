'use strict';

/**
 * Migration: Ensure JobOpening table and all framework/image columns exist
 * (and ensure RoleApplication supports guest & jobOpeningId submissions).
 *
 * Why this exists:
 * Earlier 20241229_* migrations were timestamped before 2026030818145534-create-jobopening.js
 * and added multiple columns without per-column existence checks. On production MySQL,
 * that caused JobOpening to miss imageUrl and framework columns while 20270101000000 only
 * repaired RoleApplication.
 *
 * Safe to run idempotently on both production MySQL and development SQLite.
 */

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const safeAdd = async (table, colsDesc, column, definition) => {
      if (colsDesc[column]) {
        console.log(`  - Skipped ${table}.${column} (already exists)`);
        return;
      }
      try {
        await queryInterface.addColumn(table, column, definition);
        console.log(`  ✓ Added ${table}.${column}`);
      } catch (err) {
        if (
          err.message &&
          (err.message.includes('Duplicate column') || err.message.includes('already exists'))
        ) {
          console.log(`  - Skipped ${table}.${column} (already exists)`);
        } else {
          throw err;
        }
      }
    };

    // 1. Ensure JobOpening table exists
    const rawTables = await queryInterface.showAllTables();
    const tableNames = rawTables.map(t => (typeof t === 'string' ? t : Object.values(t)[0]));
    const hasJobOpening = tableNames.some(t => t.toLowerCase() === 'jobopening');

    if (!hasJobOpening) {
      await queryInterface.createTable('JobOpening', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true
        },
        role: {
          type: Sequelize.ENUM('seller', 'marketer', 'delivery_agent', 'service_provider'),
          allowNull: false
        },
        title: {
          type: Sequelize.STRING,
          allowNull: false
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: false
        },
        imageUrl: {
          type: Sequelize.STRING,
          allowNull: false,
          defaultValue: ''
        },
        requirements: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        targetCount: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 1
        },
        status: {
          type: Sequelize.ENUM('active', 'closed', 'filled'),
          defaultValue: 'active'
        },
        deadline: {
          type: Sequelize.DATE,
          allowNull: true
        },
        createdBy: {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: 'User',
            key: 'id'
          },
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE'
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
        },
        deletedAt: {
          type: Sequelize.DATE,
          allowNull: true
        }
      });
      console.log('  ✓ Created JobOpening table');
    }

    // 2. Ensure all JobOpening columns exist (imageUrl + 13 framework columns + soft delete)
    const jobCols = await queryInterface.describeTable('JobOpening');

    await safeAdd('JobOpening', jobCols, 'imageUrl', {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: ''
    });
    await safeAdd('JobOpening', jobCols, 'requirements', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'jobDescription', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'responsibilities', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'qualifications', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'skillsRequired', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'experienceRequired', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'workingLocation', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'workingHours', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'employmentType', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'remuneration', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'benefits', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'reportingStructure', {
      type: Sequelize.STRING,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'applicationProcedure', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'selectionProcess', {
      type: Sequelize.TEXT,
      allowNull: true
    });
    await safeAdd('JobOpening', jobCols, 'deletedAt', {
      type: Sequelize.DATE,
      allowNull: true
    });

    // 3. Ensure RoleApplication has nullable userId (for guests) and jobOpeningId/deletedAt
    const hasRoleApp = tableNames.some(t => t.toLowerCase() === 'roleapplication');
    if (hasRoleApp) {
      const roleAppCols = await queryInterface.describeTable('RoleApplication');

      if (roleAppCols.userId && roleAppCols.userId.allowNull === false) {
        try {
          await queryInterface.changeColumn('RoleApplication', 'userId', {
            type: Sequelize.INTEGER,
            allowNull: true
          });
          console.log('  ✓ Made RoleApplication.userId nullable for guest applications');
        } catch (err) {
          console.warn('  ⚠️ Could not alter RoleApplication.userId allowNull:', err.message);
        }
      }

      await safeAdd('RoleApplication', roleAppCols, 'jobOpeningId', {
        type: Sequelize.INTEGER,
        allowNull: true
      });
      await safeAdd('RoleApplication', roleAppCols, 'deletedAt', {
        type: Sequelize.DATE,
        allowNull: true
      });
    }

    console.log('✅ Migration 20270102000000-job-opening-framework-fields complete');
  },

  down: async (queryInterface, Sequelize) => {
    const jobCols = await queryInterface.describeTable('JobOpening').catch(() => null);
    if (!jobCols) return;

    const cols = [
      'jobDescription', 'responsibilities', 'qualifications', 'skillsRequired',
      'experienceRequired', 'workingLocation', 'workingHours', 'employmentType',
      'remuneration', 'benefits', 'reportingStructure', 'applicationProcedure',
      'selectionProcess'
    ];
    for (const col of cols) {
      if (jobCols[col]) {
        await queryInterface.removeColumn('JobOpening', col);
      }
    }
  }
};
