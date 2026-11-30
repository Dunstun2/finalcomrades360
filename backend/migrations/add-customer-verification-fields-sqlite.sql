-- Migration: Add customer verification fields to User table (SQLite Compatible)
-- Date: 2026-10-26
-- Description: Adds fields required for marketer-created customer account verification

-- Add verification status (TEXT instead of ENUM for SQLite)
ALTER TABLE User 
ADD COLUMN customerVerificationStatus TEXT DEFAULT 'none';

-- Add verification token
ALTER TABLE User 
ADD COLUMN customerVerificationToken TEXT;

-- Add verification expiry
ALTER TABLE User 
ADD COLUMN customerVerificationExpiry DATETIME;

-- Add marketer reference
ALTER TABLE User 
ADD COLUMN createdByMarketerId INTEGER;

-- Add index for cleanup job performance
CREATE INDEX IF NOT EXISTS idx_customer_verification_cleanup 
ON User (customerVerificationStatus, customerVerificationExpiry);

-- Add index for verification token lookup
CREATE INDEX IF NOT EXISTS idx_customer_verification_token 
ON User (customerVerificationToken);
