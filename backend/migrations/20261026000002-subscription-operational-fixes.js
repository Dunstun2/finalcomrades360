'use strict';

/**
 * Migration: Subscription Operational Fixes
 *
 * Adds two columns to the Subscription table for renewal retry / dunning tracking:
 *   - renewalRetryCount      INTEGER  NOT NULL DEFAULT 0
 *   - lastRenewalAttemptAt   DATE     NULL
 *
 * Also adds three PlatformConfig rows for the distributed cron lock keys so they
 * are pre-initialised (no-op if they already exist).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('Subscription');

    // ── 1. Add renewalRetryCount ──────────────────────────────────────────────
    if (!tableDescription.renewalRetryCount) {
      await queryInterface.addColumn('Subscription', 'renewalRetryCount', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
        comment: 'Number of consecutive failed auto-renewal attempts. Reset to 0 on successful renewal.'
      });
      console.log('[Migration] Added Subscription.renewalRetryCount');
    } else {
      console.log('[Migration] Subscription.renewalRetryCount already exists — skipped');
    }

    // ── 2. Add lastRenewalAttemptAt ───────────────────────────────────────────
    if (!tableDescription.lastRenewalAttemptAt) {
      await queryInterface.addColumn('Subscription', 'lastRenewalAttemptAt', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'Timestamp of the most recent renewal attempt (successful or failed)'
      });
      console.log('[Migration] Added Subscription.lastRenewalAttemptAt');
    } else {
      console.log('[Migration] Subscription.lastRenewalAttemptAt already exists — skipped');
    }

    // ── 3. Pre-initialise cron lock keys in PlatformConfig ───────────────────
    // These are upserted so re-running the migration is safe.
    const lockKeys = [
      'cron_lock_renewal_dunning',
      'cron_lock_meal_occurrence_generation',
      'cron_lock_grace_expiry_sweep'
    ];

    for (const key of lockKeys) {
      const now = new Date().toISOString();
      const [rows] = await queryInterface.sequelize.query(
        `SELECT \`key\` FROM PlatformConfig WHERE \`key\` = '${key}' LIMIT 1`
      );
      if (rows.length === 0) {
        await queryInterface.sequelize.query(
          `INSERT INTO PlatformConfig (\`key\`, value, returnPeriod, createdAt, updatedAt) ` +
          `VALUES ('${key}', '{"lockedAt":null,"lockedBy":null}', '{"days":7,"hours":0}', '${now}', '${now}')`
        );
        console.log(`[Migration] Inserted PlatformConfig lock key: ${key}`);
      } else {
        console.log(`[Migration] PlatformConfig lock key '${key}' already exists — skipped`);
      }
    }
  },

  async down(queryInterface, Sequelize) {
    const tableDescription = await queryInterface.describeTable('Subscription');

    if (tableDescription.renewalRetryCount) {
      await queryInterface.removeColumn('Subscription', 'renewalRetryCount');
    }
    if (tableDescription.lastRenewalAttemptAt) {
      await queryInterface.removeColumn('Subscription', 'lastRenewalAttemptAt');
    }

    // Remove cron lock PlatformConfig rows
    const lockKeys = [
      'cron_lock_renewal_dunning',
      'cron_lock_meal_occurrence_generation',
      'cron_lock_grace_expiry_sweep'
    ];
    for (const key of lockKeys) {
      await queryInterface.sequelize.query(
        `DELETE FROM PlatformConfig WHERE \`key\` = '${key}'`
      );
    }
  }
};
