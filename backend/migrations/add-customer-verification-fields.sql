-- Migration: Add customer verification fields to User table
-- Date: 2026-10-26
-- Description: Adds fields required for marketer-created customer account verification

-- Add verification status enum
ALTER TABLE User 
ADD COLUMN customerVerificationStatus ENUM('pending', 'verified', 'expired', 'none') DEFAULT 'none' 
COMMENT 'Verification status for marketer-created customer accounts';

-- Add verification token
ALTER TABLE User 
ADD COLUMN customerVerificationToken VARCHAR(255) 
COMMENT 'Token sent to customer for account verification';

-- Add verification expiry
ALTER TABLE User 
ADD COLUMN customerVerificationExpiry DATETIME 
COMMENT 'Expiry date for customer verification (30 days from creation)';

-- Add marketer reference
ALTER TABLE User 
ADD COLUMN createdByMarketerId INT 
COMMENT 'ID of the marketer who created this customer account';

-- Add index for cleanup job performance
CREATE INDEX idx_customer_verification_cleanup 
ON User (customerVerificationStatus, customerVerificationExpiry);

-- Add index for verification token lookup
CREATE INDEX idx_customer_verification_token 
ON User (customerVerificationToken);
