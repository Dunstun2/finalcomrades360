-- ============================================================
-- Comrades360 Production Database Migration
-- Generated: 2026-12-01T23:30:36.037Z
-- Total Tables: 88
-- ============================================================

-- IMPORTANT: Backup your database before running this migration!
-- mysqldump -u [user] -p [database] > backup_$(date +%Y%m%d_%H%M%S).sql

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;


-- --------------------------------------------------------
-- Model: User
-- --------------------------------------------------------
-- Table: User
DROP TABLE IF EXISTS `User`;
CREATE TABLE `User` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `username` VARCHAR(255) NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(255) NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `dashboardPassword` VARCHAR(255) NULL COMMENT 'Secondary password for role-based dashboard access',
  `publicId` VARCHAR(255) NULL,
  `role` VARCHAR(255) NULL DEFAULT 'customer',
  `roles` JSON NULL COMMENT 'Array of all approved elevated roles for this user (customer is implied and not listed)',
  `activeRole` VARCHAR(255) NULL COMMENT 'Current role context for superadmin role-switching - when set, used instead of primary role for dashboard access',
  `referralCode` VARCHAR(255) NULL,
  `referredByReferralCode` VARCHAR(255) NULL COMMENT 'Referral code used during registration for marketing tracking',
  `isVerified` TINYINT(1) NULL DEFAULT 0 COMMENT 'General account verification status - used for role applicants (set true when application approved)',
  `customerVerificationStatus` TEXT NULL DEFAULT 'none' COMMENT 'Verification status for marketer-created customer accounts',
  `customerVerificationToken` VARCHAR(255) NULL COMMENT 'Token sent to customer for account verification',
  `customerVerificationExpiry` DATETIME NULL COMMENT 'Expiry date for customer verification (30 days from creation)',
  `createdByMarketerId` INT NULL COMMENT 'ID of the marketer who created this customer account',
  `applicationStatus` TEXT NULL DEFAULT 'none',
  `deletionRequested` TINYINT(1) NULL DEFAULT 0,
  `isDeactivated` TINYINT(1) NOT NULL DEFAULT 0,
  `suspendedRoles` JSON NULL COMMENT 'Array of roles that are suspended for this user (e.g., ["marketer", "seller"])',
  `isMarketerSuspended` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'DEPRECATED: Use suspendedRoles instead.',
  `isSellerSuspended` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'DEPRECATED: Use suspendedRoles instead.',
  `isDeliverySuspended` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'DEPRECATED: Use suspendedRoles instead.',
  `isFrozen` TINYINT(1) NOT NULL DEFAULT 0,
  `twoFactorEnabled` TINYINT(1) NULL DEFAULT 0,
  `twoFactorSecret` VARCHAR(255) NULL,
  `twoFactorRecoveryCodes` JSON NULL,
  `twoFactorBackupCodes` JSON NULL,
  `pendingEmail` VARCHAR(255) NULL,
  `emailChangeToken` VARCHAR(255) NULL,
  `emailChangeExpiresAt` DATETIME NULL,
  `pendingPhone` VARCHAR(255) NULL,
  `phoneOtp` VARCHAR(255) NULL,
  `phoneOtpExpiresAt` DATETIME NULL,
  `county` VARCHAR(255) NULL,
  `town` VARCHAR(255) NULL,
  `estate` VARCHAR(255) NULL,
  `houseNumber` VARCHAR(255) NULL,
  `businessName` VARCHAR(255) NULL COMMENT 'Business identity: Kitchen Name (fastfood), Store/Business Name (products), Service Provider Name (services)',
  `businessAddress` TEXT NULL COMMENT 'Seller business/store physical address',
  `businessCounty` VARCHAR(255) NULL COMMENT 'Business location county',
  `businessTown` VARCHAR(255) NULL COMMENT 'Business location town/city',
  `businessLandmark` VARCHAR(255) NULL COMMENT 'Nearby landmark for business location',
  `businessPhone` VARCHAR(255) NULL COMMENT 'Business contact phone (may differ from personal phone)',
  `businessLat` DECIMAL(10,8) NULL COMMENT 'Latitude for seller business location calculation',
  `businessLng` DECIMAL(11,8) NULL COMMENT 'Longitude for seller business location calculation',
  `autoConfirmFastFood` TINYINT(1) NULL DEFAULT 0,
  `autoConfirmProducts` TINYINT(1) NULL DEFAULT 0,
  `defaultProductShippingType` VARCHAR(255) NULL COMMENT 'Default shipping type for auto-confirmed product orders (collected_from_seller or seller_to_warehouse)',
  `sellsProducts` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Whether seller sells physical products',
  `sellsFastFood` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Whether seller sells fast food/meals',
  `offersServices` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Whether seller offers services',
  `gender` TEXT NULL,
  `bio` TEXT NULL,
  `dateOfBirth` DATETIME NULL,
  `campus` VARCHAR(255) NULL,
  `emailVerified` TINYINT(1) NULL DEFAULT 0,
  `phoneVerified` TINYINT(1) NULL DEFAULT 0,
  `nationalIdUrl` TEXT NULL,
  `nationalIdStatus` TEXT NULL DEFAULT 'none',
  `nationalIdRejectionReason` VARCHAR(255) NULL,
  `nationalIdNumber` VARCHAR(255) NULL COMMENT 'National ID number provided by user/admin during verification',
  `accessRestrictions` JSON NULL,
  `banReason` VARCHAR(255) NULL,
  `emailVerificationToken` VARCHAR(255) NULL,
  `phoneVerificationCode` VARCHAR(255) NULL,
  `lastLogin` DATETIME NULL,
  `profileImage` VARCHAR(255) NULL,
  `profileVisibility` TEXT NULL DEFAULT 'public',
  `walletBalance` DECIMAL(10,2) NULL DEFAULT 0,
  `loyaltyPoints` INT NULL DEFAULT 0,
  `mustChangePassword` TINYINT(1) NULL DEFAULT 0,
  `tokenVersion` INT NULL DEFAULT 0 COMMENT 'Increment to invalidate all existing JWTs for this user (force-logout)',
  `tokenInvalidatedAt` DATETIME NULL COMMENT 'Timestamp when tokens were last invalidated',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='User model table';


-- --------------------------------------------------------
-- Model: Role
-- --------------------------------------------------------
-- Table: Roles
DROP TABLE IF EXISTS `Roles`;
CREATE TABLE `Roles` (
  `id` VARCHAR(255) NOT NULL COMMENT 'Role slug (e.g., manager, premium_seller)',
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `accessLevels` JSON NULL COMMENT 'Section-based access control',
  `permissions` JSON NULL COMMENT 'Array of specific permission strings',
  `isSystem` TINYINT(1) NULL DEFAULT 0 COMMENT 'If true, role cannot be deleted',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Role model table';


-- --------------------------------------------------------
-- Model: Category
-- --------------------------------------------------------
-- Table: Category
DROP TABLE IF EXISTS `Category`;
CREATE TABLE `Category` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `emoji` VARCHAR(10) NULL DEFAULT '📦',
  `slug` VARCHAR(255) NOT NULL,
  `parentId` INT NULL,
  `deletedAt` DATETIME NULL,
  `taxonomyType` TEXT NOT NULL DEFAULT 'product',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Category_parentId` FOREIGN KEY (`parentId`) REFERENCES `Category` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Category model table';


-- --------------------------------------------------------
-- Model: PlatformConfig
-- --------------------------------------------------------
-- Table: PlatformConfig
DROP TABLE IF EXISTS `PlatformConfig`;
CREATE TABLE `PlatformConfig` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(255) NOT NULL,
  `value` TEXT NOT NULL,
  `returnPeriod` JSON NOT NULL COMMENT 'Return period in days and hours',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PlatformConfig model table';


-- --------------------------------------------------------
-- Model: PlatformWallet
-- --------------------------------------------------------
-- Table: PlatformWallets
DROP TABLE IF EXISTS `PlatformWallets`;
CREATE TABLE `PlatformWallets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `totalEarned` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `totalWithdrawn` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PlatformWallet model table';


-- --------------------------------------------------------
-- Model: UserRole
-- --------------------------------------------------------
-- Table: UserRole
DROP TABLE IF EXISTS `UserRole`;
CREATE TABLE `UserRole` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `role` VARCHAR(255) NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_UserRole_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='UserRole model table';


-- --------------------------------------------------------
-- Model: Product
-- --------------------------------------------------------
-- Table: Product
DROP TABLE IF EXISTS `Product`;
CREATE TABLE `Product` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `compareAtPrice` DECIMAL(10,2) NULL,
  `cost` DECIMAL(10,2) NULL,
  `basePrice` DECIMAL(10,2) NULL DEFAULT 0 COMMENT 'Base price set by seller',
  `displayPrice` DECIMAL(10,2) NULL COMMENT 'Display price set by superadmin (takes priority over basePrice)',
  `stock` INT NOT NULL DEFAULT 0,
  `lowStockThreshold` INT NULL DEFAULT 5,
  `sku` VARCHAR(255) NULL,
  `barcode` VARCHAR(255) NULL,
  `weight` VARCHAR(255) NULL,
  `dimensions` JSON NULL,
  `coverImage` TEXT NULL,
  `galleryImages` JSON NULL,
  `images` JSON NULL,
  `shortDescription` TEXT NULL,
  `fullDescription` TEXT NULL,
  `discountPrice` DECIMAL(10,2) NULL,
  `discountPercentage` INT NULL DEFAULT 0,
  `isFlashSale` TINYINT(1) NULL DEFAULT 0,
  `unitOfMeasure` VARCHAR(255) NULL DEFAULT 'pcs',
  `status` TEXT NULL DEFAULT 'draft',
  `visibilityStatus` TEXT NULL DEFAULT 'visible',
  `reviewStatus` TEXT NULL DEFAULT 'pending',
  `reviewNotes` TEXT NULL,
  `rejectionReason` TEXT NULL,
  `keyFeatures` JSON NULL,
  `specifications` JSON NULL,
  `attributes` JSON NULL,
  `variants` JSON NULL,
  `logistics` JSON NULL,
  `deliveryMethod` VARCHAR(255) NULL DEFAULT 'Pickup',
  `deliveryCoverageZones` TEXT NULL,
  `deliveryFee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `warranty` VARCHAR(255) NULL,
  `returnPolicy` TEXT NULL,
  `keywords` TEXT NULL,
  `shareableLink` VARCHAR(255) NULL,
  `brand` VARCHAR(255) NULL,
  `model` VARCHAR(255) NULL,
  `suspended` TINYINT(1) NULL DEFAULT 0,
  `suspensionReason` TEXT NULL,
  `suspensionEndTime` DATETIME NULL,
  `suspensionDuration` INT NULL,
  `suspensionDurationUnit` VARCHAR(255) NULL,
  `suspensionAdditionalNotes` TEXT NULL,
  `relatedProducts` JSON NULL,
  `metaKeywords` TEXT NULL,
  `media` JSON NULL,
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `approved` TINYINT(1) NULL DEFAULT 0,
  `hasBeenApproved` TINYINT(1) NULL DEFAULT 0,
  `marketingEnabled` TINYINT(1) NULL DEFAULT 0,
  `marketingCommission` DECIMAL(10,2) NULL DEFAULT 0,
  `marketingCommissionType` VARCHAR(255) NULL DEFAULT 'flat',
  `marketingCommissionPercentage` DECIMAL(10,2) NULL DEFAULT 0,
  `featured` TINYINT(1) NULL DEFAULT 0,
  `tags` JSON NULL,
  `categoryId` INT NULL,
  `subcategoryId` INT NULL,
  `sellerId` INT NULL,
  `addedBy` INT NULL,
  `metaTitle` VARCHAR(255) NULL,
  `metaDescription` TEXT NULL,
  `rating` DECIMAL(3,2) NULL DEFAULT 0,
  `reviewCount` INT NULL DEFAULT 0,
  `viewCount` INT NULL DEFAULT 0,
  `soldCount` INT NULL DEFAULT 0,
  `isDigital` TINYINT(1) NULL DEFAULT 0,
  `downloadUrl` VARCHAR(255) NULL,
  `isFeatured` TINYINT(1) NULL DEFAULT 0,
  `isBoosted` TINYINT(1) NULL DEFAULT 0,
  `flashSalePrice` DECIMAL(10,2) NULL,
  `flashSaleStart` DATETIME NULL,
  `flashSaleEnd` DATETIME NULL,
  `deletedAt` DATETIME NULL,
  `deletionReason` TEXT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Product_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `Category` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Product_subcategoryId` FOREIGN KEY (`subcategoryId`) REFERENCES `Subcategory` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Product_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Product_addedBy` FOREIGN KEY (`addedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Product model table';


-- --------------------------------------------------------
-- Model: Subcategory
-- --------------------------------------------------------
-- Table: Subcategory
DROP TABLE IF EXISTS `Subcategory`;
CREATE TABLE `Subcategory` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `emoji` VARCHAR(10) NULL DEFAULT '📦',
  `slug` VARCHAR(255) NOT NULL,
  `categoryId` INT NOT NULL,
  `deletedAt` DATETIME NULL,
  `taxonomyType` TEXT NOT NULL DEFAULT 'product',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Subcategory_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `Category` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Subcategory model table';


-- --------------------------------------------------------
-- Model: Wallet
-- --------------------------------------------------------
-- Table: Wallet
DROP TABLE IF EXISTS `Wallet`;
CREATE TABLE `Wallet` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `balance` FLOAT NULL DEFAULT 0,
  `pendingBalance` FLOAT NULL DEFAULT 0,
  `successBalance` FLOAT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Wallet_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Wallet model table';


-- --------------------------------------------------------
-- Model: Notification
-- --------------------------------------------------------
-- Table: Notification
DROP TABLE IF EXISTS `Notification`;
CREATE TABLE `Notification` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `type` VARCHAR(255) NULL DEFAULT 'info',
  `read` TINYINT(1) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Notification_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Notification model table';


-- --------------------------------------------------------
-- Model: PasswordReset
-- --------------------------------------------------------
-- Table: PasswordReset
DROP TABLE IF EXISTS `PasswordReset`;
CREATE TABLE `PasswordReset` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `token` VARCHAR(255) NOT NULL,
  `expiresAt` DATETIME NOT NULL,
  `used` TINYINT(1) NOT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PasswordReset model table';


-- --------------------------------------------------------
-- Model: LoginHistory
-- --------------------------------------------------------
-- Table: LoginHistory
DROP TABLE IF EXISTS `LoginHistory`;
CREATE TABLE `LoginHistory` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `ipAddress` VARCHAR(255) NULL,
  `browser` VARCHAR(255) NULL,
  `device` VARCHAR(255) NULL,
  `os` VARCHAR(255) NULL,
  `location` VARCHAR(255) NULL,
  `status` TEXT NULL DEFAULT 'success',
  `createdAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_LoginHistory_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LoginHistory model table';


-- --------------------------------------------------------
-- Model: Otp
-- --------------------------------------------------------
-- Table: Otps
DROP TABLE IF EXISTS `Otps`;
CREATE TABLE `Otps` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NULL,
  `phone` VARCHAR(255) NULL,
  `otp` VARCHAR(255) NOT NULL,
  `expiresAt` DATETIME NOT NULL,
  `isVerified` TINYINT(1) NOT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Otp model table';


-- --------------------------------------------------------
-- Model: BlockedIP
-- --------------------------------------------------------
-- Table: BlockedIP
DROP TABLE IF EXISTS `BlockedIP`;
CREATE TABLE `BlockedIP` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ipAddress` VARCHAR(255) NOT NULL,
  `reason` VARCHAR(255) NULL,
  `blockedBy` INT NULL,
  `expiresAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BlockedIP_blockedBy` FOREIGN KEY (`blockedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BlockedIP model table';


-- --------------------------------------------------------
-- Model: VerifiedContact
-- --------------------------------------------------------
-- Table: VerifiedContact
DROP TABLE IF EXISTS `VerifiedContact`;
CREATE TABLE `VerifiedContact` (
  `id` TEXT NULL,
  `phone` VARCHAR(255) NOT NULL,
  `verifiedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='VerifiedContact model table';


-- --------------------------------------------------------
-- Model: SocialMediaAccount
-- --------------------------------------------------------
-- Table: SocialMediaAccount
DROP TABLE IF EXISTS `SocialMediaAccount`;
CREATE TABLE `SocialMediaAccount` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userReferralCode` VARCHAR(255) NOT NULL,
  `platform` TEXT NOT NULL,
  `handle` VARCHAR(255) NOT NULL,
  `isVerified` TINYINT(1) NULL DEFAULT 0,
  `verifiedAt` DATETIME NULL,
  `verificationStatus` TEXT NULL DEFAULT 'pending',
  `verificationMessage` TEXT NULL,
  `profileUrl` VARCHAR(255) NULL,
  `metadata` JSON NULL,
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `lastUsedAt` DATETIME NULL,
  `totalClicks` INT NULL DEFAULT 0,
  `totalConversions` INT NULL DEFAULT 0,
  `totalEarnings` DECIMAL(10,2) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SocialMediaAccount_userReferralCode` FOREIGN KEY (`userReferralCode`) REFERENCES `User` (`referralCode`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SocialMediaAccount model table';


-- --------------------------------------------------------
-- Model: Wishlist
-- --------------------------------------------------------
-- Table: Wishlist
DROP TABLE IF EXISTS `Wishlist`;
CREATE TABLE `Wishlist` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `productId` INT NULL,
  `serviceId` INT NULL,
  `fastFoodId` INT NULL,
  `itemType` TEXT NOT NULL DEFAULT 'product',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Wishlist_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Wishlist_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Wishlist_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Wishlist_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Wishlist model table';


-- --------------------------------------------------------
-- Model: Order
-- --------------------------------------------------------
-- Table: Order
DROP TABLE IF EXISTS `Order`;
CREATE TABLE `Order` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NULL,
  `orderNumber` VARCHAR(255) NOT NULL,
  `checkoutGroupId` VARCHAR(255) NULL,
  `checkoutOrderNumber` VARCHAR(255) NULL,
  `total` FLOAT NULL DEFAULT 0,
  `status` TEXT NULL DEFAULT 'order_placed',
  `returnStatus` TEXT NULL DEFAULT 'none',
  `paymentMethod` VARCHAR(255) NOT NULL,
  `paymentType` TEXT NULL,
  `paymentSubType` TEXT NULL,
  `paymentConfirmed` TINYINT(1) NULL DEFAULT 0,
  `deliveryAgentId` INT NULL,
  `primaryReferralCode` VARCHAR(255) NULL COMMENT 'Referral code entered at checkout (order-specific)',
  `secondaryReferralCode` VARCHAR(255) NULL COMMENT 'Referral code from user registration (User.referredByReferralCode)',
  `totalCommission` FLOAT NULL DEFAULT 0,
  `deliveryFee` FLOAT NULL DEFAULT 0,
  `deliveryAddress` TEXT NULL,
  `deliveryMethod` VARCHAR(255) NULL,
  `pickStation` VARCHAR(255) NULL,
  `addressDetails` TEXT NULL,
  `addressUpdatedAt` DATETIME NULL,
  `addressUpdatedBy` TEXT NULL,
  `cancelledAt` DATETIME NULL,
  `cancelReason` TEXT NULL,
  `cancelledBy` TEXT NULL,
  `trackingNumber` VARCHAR(255) NULL,
  `trackingUpdates` TEXT NULL,
  `estimatedDelivery` DATETIME NULL,
  `actualDelivery` DATETIME NULL,
  `deliveryNotes` TEXT NULL,
  `deliveryAttempts` INT NULL DEFAULT 0,
  `lastDeliveryAttempt` DATETIME NULL,
  `paymentId` VARCHAR(255) NULL,
  `items` INT NOT NULL DEFAULT 0,
  `paymentProofUrl` VARCHAR(255) NULL COMMENT 'URL to uploaded payment screenshot',
  `sellerId` INT NULL,
  `shippingType` TEXT NULL,
  `sellerConfirmed` TINYINT(1) NULL DEFAULT 0,
  `sellerConfirmedAt` DATETIME NULL,
  `sellerConfirmedBy` INT NULL,
  `superAdminConfirmed` TINYINT(1) NULL DEFAULT 0,
  `superAdminConfirmedAt` DATETIME NULL,
  `superAdminConfirmedBy` INT NULL,
  `warehouseArrivalDate` DATETIME NULL,
  `pickedUpAt` DATETIME NULL COMMENT 'When delivery agent confirmed collection/pickup',
  `communicationLog` JSON NULL,
  `isMarketingOrder` TINYINT(1) NULL DEFAULT 0,
  `customerName` VARCHAR(255) NULL,
  `customerPhone` VARCHAR(255) NULL,
  `customerEmail` VARCHAR(255) NULL,
  `marketingDeliveryAddress` TEXT NULL,
  `warehouseId` INT NULL COMMENT 'Origin warehouse for warehouse_to_customer',
  `deliveryType` TEXT NULL COMMENT 'Type of delivery route — null until admin specifies during assignment',
  `pickupLocation` TEXT NULL COMMENT 'Pickup address for customer_to_warehouse or seller_to_customer deliveries',
  `deliveryInstructions` TEXT NULL COMMENT 'Special instructions for delivery agent',
  `deliveryRating` INT NULL COMMENT 'Customer rating for delivery (1-5 stars)',
  `deliveryReview` TEXT NULL COMMENT 'Customer feedback for delivery',
  `deliveryRatedAt` DATETIME NULL COMMENT 'Timestamp when delivery was rated',
  `deliveryLat` DECIMAL(10,8) NULL COMMENT 'Latitude for customer delivery location',
  `deliveryLng` DECIMAL(11,8) NULL COMMENT 'Longitude for customer delivery location',
  `submissionDeadline` DATETIME NULL COMMENT 'Deadline for seller to drop off at warehouse',
  `pickupStationId` INT NULL COMMENT 'FK to PickupStation',
  `selfDispatcherName` VARCHAR(255) NULL,
  `selfDispatcherContact` VARCHAR(255) NULL,
  `expectedWarehouseArrival` DATETIME NULL,
  `sellerHandoverConfirmed` TINYINT(1) NULL DEFAULT 0,
  `sellerHandoverConfirmedAt` DATETIME NULL,
  `marketerId` INT NULL COMMENT 'FK to User (marketer) who placed the order',
  `processingBy` INT NULL COMMENT 'User ID of admin/logistics manager currently editing',
  `processingAction` VARCHAR(255) NULL COMMENT 'Type of action being performed (e.g., assigning, auditing)',
  `processingTimeout` DATETIME NULL COMMENT 'When the current processing lock expires',
  `adminRoutingStrategy` TEXT NULL COMMENT 'Admin-determined routing strategy for order fulfillment',
  `destinationWarehouseId` INT NULL COMMENT 'Destination warehouse for seller deliveries (admin-specified)',
  `destinationPickStationId` INT NULL COMMENT 'Destination pick station for seller deliveries (admin-specified)',
  `destinationFastFoodPickupPointId` INT NULL COMMENT 'Destination fastfood pickup point for fastfood routing',
  `isMultiSellerOrder` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Auto-calculated: true if order has items from multiple sellers',
  `adminRoutingNotes` TEXT NULL COMMENT 'Admin notes about routing decision (visible to sellers)',
  `totalBasePrice` FLOAT NULL DEFAULT 0 COMMENT 'Cached sum of seller earnings (basePrice * quantity) for all internal items',
  `batchId` INT NULL,
  `originalTextBlock` TEXT NULL COMMENT 'Original text block used to create this direct order',
  `thankYouSent` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether the automated thank you message has been sent',
  `deliveryTimePreference` VARCHAR(255) NULL COMMENT 'Customer preferred time of delivery',
  `cancelRequested` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether a marketer or customer requested cancellation',
  `promoCode` VARCHAR(255) NULL COMMENT 'Promo code applied to the order',
  `discountAmount` FLOAT NULL DEFAULT 0 COMMENT 'Amount discounted via promo code',
  `voucherCode` VARCHAR(255) NULL COMMENT 'Voucher code redeemed for this order',
  `voucherAmount` FLOAT NULL DEFAULT 0 COMMENT 'Amount of order paid via voucher balance',
  `cashbackProcessed` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether cashback has been processed for this order',
  `cashbackAmount` FLOAT NULL DEFAULT 0 COMMENT 'Amount of cashback credited for this order',
  `needsPaymentVerification` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether this order requires manual payment verification',
  `paymentVerificationStatus` TEXT NULL COMMENT 'Status of payment verification',
  `paymentVerifiedAt` DATETIME NULL COMMENT 'When payment was verified by admin',
  `paymentVerifiedBy` INT NULL COMMENT 'User ID of admin who verified payment',
  `paymentRejectionReason` TEXT NULL COMMENT 'Reason for payment rejection',
  `guestData` JSON NULL COMMENT 'Guest user information (name, email, phone) for subscription orders',
  `subscriptionId` INT NULL COMMENT 'Associated subscription ID for subscription orders',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Order_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_deliveryAgentId` FOREIGN KEY (`deliveryAgentId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_sellerConfirmedBy` FOREIGN KEY (`sellerConfirmedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_superAdminConfirmedBy` FOREIGN KEY (`superAdminConfirmedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_warehouseId` FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_pickupStationId` FOREIGN KEY (`pickupStationId`) REFERENCES `PickupStation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_marketerId` FOREIGN KEY (`marketerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_destinationWarehouseId` FOREIGN KEY (`destinationWarehouseId`) REFERENCES `Warehouse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_destinationPickStationId` FOREIGN KEY (`destinationPickStationId`) REFERENCES `PickupStation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_destinationFastFoodPickupPointId` FOREIGN KEY (`destinationFastFoodPickupPointId`) REFERENCES `FastFoodPickupPoint` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_batchId` FOREIGN KEY (`batchId`) REFERENCES `Batches` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_paymentVerifiedBy` FOREIGN KEY (`paymentVerifiedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Order_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Order model table';


-- --------------------------------------------------------
-- Model: OrderItem
-- --------------------------------------------------------
-- Table: OrderItem
DROP TABLE IF EXISTS `OrderItem`;
CREATE TABLE `OrderItem` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NOT NULL,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `name` VARCHAR(255) NOT NULL,
  `price` FLOAT NOT NULL,
  `quantity` INT NOT NULL,
  `variantId` VARCHAR(255) NULL COMMENT 'Identifier for size variant (e.g. "Large")',
  `comboId` VARCHAR(255) NULL COMMENT 'Identifier for combo option',
  `itemLabel` VARCHAR(255) NULL COMMENT 'Human-readable label with variant/combo (e.g. "Burger - Large")',
  `total` FLOAT NULL DEFAULT 0 COMMENT 'price * quantity',
  `basePrice` FLOAT NULL DEFAULT 0 COMMENT 'original base price from seller',
  `commissionAmount` FLOAT NULL DEFAULT 0 COMMENT 'marketing commission for this item',
  `deliveryFee` FLOAT NULL DEFAULT 0 COMMENT 'item-specific delivery fee',
  `itemType` TEXT NULL DEFAULT 'product',
  `sellerId` INT NULL COMMENT 'FK to User (seller) who owns this item',
  `returnStatus` TEXT NULL DEFAULT 'none',
  `returnedQuantity` INT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_OrderItem_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_OrderItem_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_OrderItem_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_OrderItem_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_OrderItem_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='OrderItem model table';


-- --------------------------------------------------------
-- Model: Cart
-- --------------------------------------------------------
-- Table: Cart
DROP TABLE IF EXISTS `Cart`;
CREATE TABLE `Cart` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `itemType` VARCHAR(255) NOT NULL DEFAULT 'product',
  `variantId` VARCHAR(255) NULL COMMENT 'Identifier for size variant (e.g. "Large")',
  `comboId` VARCHAR(255) NULL COMMENT 'Identifier for combo option',
  `cartType` VARCHAR(255) NOT NULL DEFAULT 'personal' COMMENT 'Type of cart: personal or marketing',
  `quantity` INT NOT NULL DEFAULT 1,
  `price` FLOAT NOT NULL,
  `total` FLOAT NOT NULL,
  `deliveryFee` FLOAT NULL DEFAULT 0 COMMENT 'Delivery fee for this item',
  `itemCommission` FLOAT NULL DEFAULT 0 COMMENT 'Marketing commission for this item (quantity * unit commission)',
  `batchId` INT NULL,
  `preparationChoice` VARCHAR(255) NULL COMMENT 'Customer choice for BOTH mode items: "ready" or "made_to_order"',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Cart_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Cart_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Cart_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Cart_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Cart_batchId` FOREIGN KEY (`batchId`) REFERENCES `Batches` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Cart model table';


-- --------------------------------------------------------
-- Model: CartItem
-- --------------------------------------------------------
-- Table: CartItem
DROP TABLE IF EXISTS `CartItem`;
CREATE TABLE `CartItem` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `cartId` INT NOT NULL,
  `productId` INT NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_CartItem_cartId` FOREIGN KEY (`cartId`) REFERENCES `Cart` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_CartItem_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='CartItem model table';


-- --------------------------------------------------------
-- Model: Payment
-- --------------------------------------------------------
-- Table: Payment
DROP TABLE IF EXISTS `Payment`;
CREATE TABLE `Payment` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NULL,
  `checkoutGroupId` VARCHAR(255) NULL,
  `userId` INT NOT NULL,
  `paymentMethod` TEXT NOT NULL,
  `paymentType` TEXT NOT NULL DEFAULT 'prepay',
  `amount` FLOAT NOT NULL,
  `currency` VARCHAR(3) NOT NULL DEFAULT 'KES',
  `status` TEXT NOT NULL DEFAULT 'pending',
  `mpesaReceiptNumber` VARCHAR(255) NULL,
  `mpesaTransactionId` VARCHAR(255) NULL,
  `mpesaPhoneNumber` VARCHAR(255) NULL,
  `mpesaMerchantRequestId` VARCHAR(255) NULL,
  `mpesaCheckoutRequestId` VARCHAR(255) NULL,
  `bankReference` VARCHAR(255) NULL,
  `bankName` VARCHAR(255) NULL,
  `accountNumber` VARCHAR(255) NULL,
  `transactionId` VARCHAR(255) NULL,
  `externalTransactionId` VARCHAR(255) NULL,
  `paymentDate` DATETIME NULL,
  `failureReason` TEXT NULL,
  `metadata` TEXT NULL,
  `refundAmount` FLOAT NULL DEFAULT 0,
  `refundReason` TEXT NULL,
  `refundedAt` DATETIME NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `callbackUrl` TEXT NULL,
  `initiatedAt` DATETIME NULL,
  `completedAt` DATETIME NULL,
  `expiredAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Payment_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Payment_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Payment model table';


-- --------------------------------------------------------
-- Model: Transaction
-- --------------------------------------------------------
-- Table: Transaction
DROP TABLE IF EXISTS `Transaction`;
CREATE TABLE `Transaction` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `amount` FLOAT NOT NULL,
  `type` VARCHAR(255) NOT NULL,
  `status` VARCHAR(255) NOT NULL DEFAULT 'pending',
  `description` VARCHAR(255) NULL,
  `note` VARCHAR(255) NULL,
  `orderId` INT NULL,
  `checkoutGroupId` VARCHAR(255) NULL,
  `metadata` TEXT NULL,
  `fee` FLOAT NOT NULL DEFAULT 0,
  `walletType` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Transaction_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Transaction_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Transaction model table';


-- --------------------------------------------------------
-- Model: HandoverCode
-- --------------------------------------------------------
-- Table: HandoverCode
DROP TABLE IF EXISTS `HandoverCode`;
CREATE TABLE `HandoverCode` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(5) NOT NULL COMMENT '5-digit numeric confirmation code',
  `orderId` INT NOT NULL COMMENT 'The order this handover is for',
  `taskId` INT NULL COMMENT 'The delivery task this handover is for (if applicable)',
  `handoverType` VARCHAR(255) NOT NULL COMMENT 'Type of handover: seller_to_agent | agent_to_warehouse | warehouse_to_agent | agent_to_station | agent_to_customer',
  `initiatorId` VARCHAR(255) NOT NULL COMMENT 'User ID of the person who generated the code (the giver). Can be an INTEGER or a synthetic STRING for stations.',
  `confirmerId` VARCHAR(255) NULL COMMENT 'User ID of the person who confirmed the code (the receiver). Can be an INTEGER or a synthetic STRING for stations.',
  `status` VARCHAR(255) NOT NULL DEFAULT 'pending' COMMENT 'pending | confirmed | expired',
  `expiresAt` DATETIME NOT NULL COMMENT 'When the code expires (1 hour from generation)',
  `confirmedAt` DATETIME NULL COMMENT 'When the code was successfully confirmed',
  `notes` TEXT NULL COMMENT 'Optional notes recorded at the time of handover',
  `autoConfirmAt` DATETIME NULL COMMENT 'Timestamp for automatic status update to Delivered if code is ignored',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_HandoverCode_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_HandoverCode_taskId` FOREIGN KEY (`taskId`) REFERENCES `DeliveryTask` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_HandoverCode_initiatorId` FOREIGN KEY (`initiatorId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_HandoverCode_confirmerId` FOREIGN KEY (`confirmerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='HandoverCode model table';


-- --------------------------------------------------------
-- Model: DeliveryTask
-- --------------------------------------------------------
-- Table: DeliveryTask
DROP TABLE IF EXISTS `DeliveryTask`;
CREATE TABLE `DeliveryTask` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NOT NULL COMMENT 'Reference to the order being delivered',
  `deliveryAgentId` INT NULL COMMENT 'Delivery agent assigned to this task',
  `deliveryType` VARCHAR(255) NULL COMMENT 'Type of delivery route',
  `pickupLocation` TEXT NULL COMMENT 'Address/location for pickup (warehouse, customer, or seller address)',
  `deliveryLocation` TEXT NULL COMMENT 'Address/location for delivery',
  `status` VARCHAR(255) NOT NULL DEFAULT 'assigned' COMMENT 'Current status of the delivery task',
  `assignedAt` DATETIME NULL COMMENT 'When the task was assigned to an agent',
  `acceptedAt` DATETIME NULL COMMENT 'When the agent accepted the task',
  `arrivedAt` DATETIME NULL COMMENT 'When the agent arrived at the pickup location',
  `collectedAt` DATETIME NULL COMMENT 'When the agent confirmed collection at pickup location',
  `startedAt` DATETIME NULL COMMENT 'When the agent started the delivery',
  `completedAt` DATETIME NULL COMMENT 'When the delivery was completed',
  `estimatedDeliveryTime` DATETIME NULL COMMENT 'Estimated delivery completion time',
  `notes` TEXT NULL COMMENT 'Additional notes or instructions for the delivery',
  `agentNotes` TEXT NULL COMMENT 'Notes added by the delivery agent during/after delivery',
  `failureReason` TEXT NULL COMMENT 'Reason for failed delivery',
  `rejectionReason` TEXT NULL COMMENT 'Reason for task rejection by agent',
  `proofOfDelivery` TEXT NULL COMMENT 'URL to proof of delivery image/signature',
  `currentLocation` TEXT NULL COMMENT 'Last known location during delivery (JSON: {lat, lng, timestamp})',
  `distanceKm` FLOAT NULL COMMENT 'Calculated distance in kilometers',
  `deliveryFee` FLOAT NULL DEFAULT 0 COMMENT 'Delivery fee for this task',
  `agentEarnings` FLOAT NULL DEFAULT 0 COMMENT 'Agent earnings from this delivery',
  `agentShare` FLOAT NULL DEFAULT 0 COMMENT 'Locked agent share percentage at the time of assignment',
  `systemRevenueClaimed` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Whether the platform system revenue share has been collected',
  `systemRevenueClaimedAt` DATETIME NULL COMMENT 'When the system revenue was collected',
  `systemRevenueAmount` FLOAT NULL DEFAULT 0 COMMENT 'The platform system share amount collected from this task',
  `warningSentAt` DATETIME NULL COMMENT 'When a collection-delay warning was sent to the agent — prevents duplicate warnings',
  `collectionAlertedAt` DATETIME NULL COMMENT 'When the customer was notified that the order is ready for collection',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_DeliveryTask_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryTask_deliveryAgentId` FOREIGN KEY (`deliveryAgentId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='DeliveryTask model table';


-- --------------------------------------------------------
-- Model: DeliveryMessage
-- --------------------------------------------------------
-- Table: DeliveryMessage
DROP TABLE IF EXISTS `DeliveryMessage`;
CREATE TABLE `DeliveryMessage` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NOT NULL COMMENT 'Associated order',
  `senderId` INT NOT NULL COMMENT 'User ID of the sender',
  `receiverId` INT NOT NULL COMMENT 'User ID of the receiver',
  `message` TEXT NOT NULL,
  `isRead` TINYINT(1) NULL DEFAULT 0,
  `type` VARCHAR(255) NOT NULL DEFAULT 'text',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_DeliveryMessage_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryMessage_senderId` FOREIGN KEY (`senderId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryMessage_receiverId` FOREIGN KEY (`receiverId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='DeliveryMessage model table';


-- --------------------------------------------------------
-- Model: ProductVariant
-- --------------------------------------------------------
-- Table: ProductVariant
DROP TABLE IF EXISTS `ProductVariant`;
CREATE TABLE `ProductVariant` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `type` TEXT NULL DEFAULT 'custom',
  `options` JSON NOT NULL,
  `displayOrder` INT NULL DEFAULT 0,
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `isRequired` TINYINT(1) NULL DEFAULT 1,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductVariant_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductVariant model table';


-- --------------------------------------------------------
-- Model: ProductView
-- --------------------------------------------------------
-- Table: ProductView
DROP TABLE IF EXISTS `ProductView`;
CREATE TABLE `ProductView` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `userId` INT NULL,
  `marketerId` INT NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `referralSource` VARCHAR(255) NULL,
  `sessionId` VARCHAR(255) NULL,
  `viewDuration` INT NULL DEFAULT 0,
  `deviceType` VARCHAR(255) NULL,
  `location` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductView_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductView_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductView_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductView_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductView_marketerId` FOREIGN KEY (`marketerId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductView model table';


-- --------------------------------------------------------
-- Model: ProductReview
-- --------------------------------------------------------
-- Table: ProductReviews
DROP TABLE IF EXISTS `ProductReviews`;
CREATE TABLE `ProductReviews` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `rating` INT NOT NULL,
  `comment` TEXT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `userId` INT NOT NULL,
  `productId` INT NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductReviews_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductReviews_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductReview model table';


-- --------------------------------------------------------
-- Model: ProductInquiry
-- --------------------------------------------------------
-- Table: ProductInquiry
DROP TABLE IF EXISTS `ProductInquiry`;
CREATE TABLE `ProductInquiry` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `userId` INT NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `priority` TEXT NULL DEFAULT 'medium',
  `assignedTo` INT NULL,
  `response` TEXT NULL,
  `respondedAt` DATETIME NULL,
  `resolvedAt` DATETIME NULL,
  `userAgent` TEXT NULL,
  `ipAddress` VARCHAR(255) NULL,
  `sessionId` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductInquiry_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductInquiry_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductInquiry_assignedTo` FOREIGN KEY (`assignedTo`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductInquiry model table';


-- --------------------------------------------------------
-- Model: ProductInquiryReply
-- --------------------------------------------------------
-- Table: ProductInquiryReplies
DROP TABLE IF EXISTS `ProductInquiryReplies`;
CREATE TABLE `ProductInquiryReplies` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productInquiryId` INT NOT NULL,
  `userId` INT NOT NULL,
  `content` TEXT NOT NULL,
  `isAdminReply` TINYINT(1) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductInquiryReplies_productInquiryId` FOREIGN KEY (`productInquiryId`) REFERENCES `ProductInquiry` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductInquiryReplies_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductInquiryReply model table';


-- --------------------------------------------------------
-- Model: StockReservation
-- --------------------------------------------------------
-- Table: StockReservations
DROP TABLE IF EXISTS `StockReservations`;
CREATE TABLE `StockReservations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `userId` INT NOT NULL,
  `quantity` INT NOT NULL COMMENT 'Reserved quantity',
  `warehouseId` INT NULL COMMENT 'Specific warehouse allocation',
  `sessionId` VARCHAR(255) NULL COMMENT 'Checkout session identifier for bulk release',
  `orderId` INT NULL COMMENT 'Null until order created, then fulfilled',
  `status` TEXT NULL DEFAULT 'active' COMMENT 'Lifecycle state of reservation',
  `expiresAt` DATETIME NOT NULL COMMENT 'Auto-release if expired',
  `releasedAt` DATETIME NULL COMMENT 'Timestamp when released (fulfilled/cancelled/expired)',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_StockReservations_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_StockReservations_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_StockReservations_warehouseId` FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_StockReservations_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='StockReservation model table';


-- --------------------------------------------------------
-- Model: StockAuditLog
-- --------------------------------------------------------
-- Table: StockAuditLogs
DROP TABLE IF EXISTS `StockAuditLogs`;
CREATE TABLE `StockAuditLogs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `warehouseId` INT NULL,
  `changeType` TEXT NOT NULL,
  `quantityBefore` INT NOT NULL COMMENT 'Stock level before change',
  `quantityChange` INT NOT NULL COMMENT 'Positive for increase, negative for decrease',
  `quantityAfter` INT NOT NULL COMMENT 'Stock level after change',
  `orderId` INT NULL COMMENT 'Related order if applicable',
  `userId` INT NULL COMMENT 'User who triggered the change',
  `reason` TEXT NULL COMMENT 'Explanation for manual adjustments',
  `metadata` JSON NULL COMMENT 'Additional context (transfer details, bulk import summary, etc.)',
  `createdAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_StockAuditLogs_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_StockAuditLogs_warehouseId` FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_StockAuditLogs_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_StockAuditLogs_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='StockAuditLog model table';


-- --------------------------------------------------------
-- Model: Batch
-- --------------------------------------------------------
-- Table: Batches
DROP TABLE IF EXISTS `Batches`;
CREATE TABLE `Batches` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `startTime` VARCHAR(255) NOT NULL COMMENT 'Batch start time (HH:MM)',
  `endTime` VARCHAR(255) NOT NULL COMMENT 'Batch end time (HH:MM)',
  `expectedDelivery` VARCHAR(255) NOT NULL COMMENT 'Expected delivery time (HH:MM)',
  `status` TEXT NULL DEFAULT 'Scheduled',
  `isAutomated` TINYINT(1) NULL DEFAULT 0,
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether this batch is visible on the customer side',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Batch model table';


-- --------------------------------------------------------
-- Model: ReturnRequest
-- --------------------------------------------------------
-- Table: ReturnRequests
DROP TABLE IF EXISTS `ReturnRequests`;
CREATE TABLE `ReturnRequests` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NOT NULL,
  `userId` INT NOT NULL COMMENT 'Customer who requested the return',
  `sellerId` INT NULL,
  `items` TEXT NOT NULL COMMENT 'JSON array of items: [{orderItemId, quantity, reason}]',
  `reasonCategory` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `images` TEXT NULL COMMENT 'JSON array of image URLs',
  `status` VARCHAR(255) NULL DEFAULT 'pending',
  `pickupMethod` VARCHAR(255) NULL DEFAULT 'agent_pickup',
  `pickupAddress` TEXT NULL,
  `pickupStationId` INT NULL,
  `adminNotes` TEXT NULL,
  `refundId` INT NULL,
  `resolvedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ReturnRequests_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ReturnRequests_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ReturnRequests_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ReturnRequests_pickupStationId` FOREIGN KEY (`pickupStationId`) REFERENCES `PickupStation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ReturnRequests_refundId` FOREIGN KEY (`refundId`) REFERENCES `Refunds` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ReturnRequest model table';


-- --------------------------------------------------------
-- Model: ProductDeletionRequest
-- --------------------------------------------------------
-- Table: ProductDeletionRequest
DROP TABLE IF EXISTS `ProductDeletionRequest`;
CREATE TABLE `ProductDeletionRequest` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `sellerId` INT NOT NULL,
  `reason` TEXT NOT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `adminId` INT NULL,
  `adminNotes` TEXT NULL,
  `reviewedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ProductDeletionRequest_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductDeletionRequest_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ProductDeletionRequest_adminId` FOREIGN KEY (`adminId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ProductDeletionRequest model table';


-- --------------------------------------------------------
-- Model: FastFood
-- --------------------------------------------------------
-- Table: FastFoods
DROP TABLE IF EXISTS `FastFoods`;
CREATE TABLE `FastFoods` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `category` VARCHAR(255) NOT NULL,
  `categoryId` INT NULL,
  `shortDescription` TEXT NOT NULL,
  `description` TEXT NULL,
  `mainImage` VARCHAR(255) NULL DEFAULT '/uploads/default-food.jpg',
  `galleryImages` JSON NULL,
  `basePrice` DECIMAL(10,2) NOT NULL,
  `discountPercentage` INT NULL DEFAULT 0,
  `displayPrice` DECIMAL(10,2) NULL,
  `discountPrice` DECIMAL(10,2) NULL,
  `availableFrom` VARCHAR(255) NULL,
  `availableTo` VARCHAR(255) NULL,
  `availabilityDays` JSON NULL,
  `preparationTimeMinutes` INT NOT NULL,
  `preparationType` VARCHAR(50) NOT NULL DEFAULT 'made_to_order',
  `readyQuantity` INT NULL,
  `sizeVariants` JSON NULL,
  `isComboOption` TINYINT(1) NULL DEFAULT 0,
  `comboOptions` JSON NULL,
  `ingredients` JSON NULL,
  `kitchenVendor` VARCHAR(255) NULL,
  `vendorLocation` VARCHAR(255) NULL COMMENT 'Human readable address/location of the kitchen',
  `vendorLat` DECIMAL(10,8) NULL COMMENT 'Latitude for distance calculation',
  `vendorLng` DECIMAL(11,8) NULL COMMENT 'Longitude for distance calculation',
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `deliveryTimeEstimateMinutes` INT NOT NULL,
  `pickupAvailable` TINYINT(1) NULL DEFAULT 1,
  `pickupLocation` VARCHAR(255) NULL,
  `deliveryAreaLimits` JSON NULL,
  `vendor` INT NOT NULL,
  `ratings` JSON NULL,
  `orderCount` INT NULL DEFAULT 0,
  `status` TEXT NOT NULL DEFAULT 'pending',
  `reviewStatus` TEXT NULL DEFAULT 'pending',
  `approved` TINYINT(1) NULL DEFAULT 0,
  `hasBeenApproved` TINYINT(1) NULL DEFAULT 0,
  `reviewNotes` TEXT NULL,
  `rejectionReason` TEXT NULL,
  `addedBy` INT NULL,
  `deletedAt` DATETIME NULL COMMENT 'Timestamp when the fast food item was soft deleted',
  `deletionReason` TEXT NULL,
  `changes` JSON NULL,
  `tags` JSON NULL,
  `isAvailable` TINYINT(1) NULL DEFAULT 1,
  `allergens` JSON NULL,
  `customizations` JSON NULL,
  `nutritionalInfo` JSON NULL,
  `spiceLevel` VARCHAR(255) NULL DEFAULT 'none',
  `dailyLimit` INT NULL DEFAULT 0,
  `estimatedServings` VARCHAR(255) NULL DEFAULT '1 person',
  `dietaryTags` JSON NULL,
  `isFeatured` TINYINT(1) NULL DEFAULT 0,
  `isBoosted` TINYINT(1) NULL DEFAULT 0,
  `minOrderQty` INT NULL DEFAULT 1,
  `maxOrderQty` INT NULL,
  `deliveryFeeType` TEXT NOT NULL DEFAULT 'fixed',
  `deliveryFee` DECIMAL(10,2) NULL COMMENT 'Must be set by superadmin during listing. null=not set, 0=free delivery',
  `prepareOnOrderDeliveryFee` DECIMAL(10,2) NULL COMMENT 'Delivery fee for items ordered from "Prepared on Order" section',
  `readyToOrderDeliveryFee` DECIMAL(10,2) NULL COMMENT 'Delivery fee for items ordered from "Ready to Eat" section',
  `deliveryCoverageZones` TEXT NULL,
  `marketingEnabled` TINYINT(1) NULL DEFAULT 0,
  `marketingCommissionType` VARCHAR(255) NOT NULL DEFAULT 'flat',
  `marketingCommissionPercentage` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `marketingCommission` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `marketingDuration` INT NOT NULL DEFAULT 30,
  `marketingStartDate` DATETIME NULL,
  `marketingEndDate` DATETIME NULL,
  `availabilityMode` TEXT NOT NULL DEFAULT 'AUTO' COMMENT 'Manual status override: AUTO follows schedule, OPEN forces open, CLOSED forces closed',
  `subcategoryId` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_FastFoods_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `Category` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_FastFoods_vendor` FOREIGN KEY (`vendor`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_FastFoods_addedBy` FOREIGN KEY (`addedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_FastFoods_subcategoryId` FOREIGN KEY (`subcategoryId`) REFERENCES `Subcategory` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='FastFood model table';


-- --------------------------------------------------------
-- Model: FastFoodWorker
-- --------------------------------------------------------
-- Table: FastFoodWorkers
DROP TABLE IF EXISTS `FastFoodWorkers`;
CREATE TABLE `FastFoodWorkers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL COMMENT 'Worker user account',
  `sellerId` INT NOT NULL COMMENT 'Seller/Kitchen owner who created this worker',
  `fastFoodId` INT NOT NULL COMMENT 'FastFood item assigned to worker',
  `name` VARCHAR(255) NOT NULL COMMENT 'Worker full name',
  `phone` VARCHAR(255) NOT NULL COMMENT 'Worker contact number',
  `email` VARCHAR(255) NULL COMMENT 'Worker email (optional)',
  `notificationChannels` JSON NULL COMMENT 'Preferred notification channels',
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether worker is currently active',
  `permissions` JSON NULL COMMENT 'Worker permissions for their assigned fastfood',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_FastFoodWorkers_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_FastFoodWorkers_sellerId` FOREIGN KEY (`sellerId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_FastFoodWorkers_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='FastFoodWorker model table';


-- --------------------------------------------------------
-- Model: FastFoodReview
-- --------------------------------------------------------
-- Table: FastFoodReviews
DROP TABLE IF EXISTS `FastFoodReviews`;
CREATE TABLE `FastFoodReviews` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `rating` INT NOT NULL,
  `comment` TEXT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `userId` INT NOT NULL,
  `fastFoodId` INT NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='FastFoodReview model table';


-- --------------------------------------------------------
-- Model: FastFoodPickupPoint
-- --------------------------------------------------------
-- Table: FastFoodPickupPoint
DROP TABLE IF EXISTS `FastFoodPickupPoint`;
CREATE TABLE `FastFoodPickupPoint` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `address` TEXT NOT NULL,
  `contactName` VARCHAR(255) NULL,
  `contactPhone` VARCHAR(255) NOT NULL,
  `deliveryFee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='FastFoodPickupPoint model table';


-- --------------------------------------------------------
-- Model: Service
-- --------------------------------------------------------
-- Table: Services
DROP TABLE IF EXISTS `Services`;
CREATE TABLE `Services` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `basePrice` DECIMAL(10,2) NOT NULL COMMENT 'Initial price set by seller or super admin',
  `isPriceStartingFrom` TINYINT(1) NOT NULL DEFAULT 0,
  `deliveryTime` VARCHAR(255) NOT NULL,
  `availability` TEXT NOT NULL,
  `location` VARCHAR(255) NOT NULL,
  `vendorLocation` VARCHAR(255) NULL COMMENT 'Precise location/address for smart filtering',
  `vendorLat` DECIMAL(10,8) NULL,
  `vendorLng` DECIMAL(11,8) NULL,
  `isOnline` TINYINT(1) NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL DEFAULT 'pending',
  `userId` INT NOT NULL,
  `addedBy` INT NULL,
  `categoryId` INT NOT NULL,
  `subcategoryId` INT NULL,
  `rating` FLOAT NULL DEFAULT 0,
  `reviewCount` INT NULL DEFAULT 0,
  `displayPrice` DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'Reference price set by admin (before discount)',
  `discountPrice` DECIMAL(10,2) NULL COMMENT 'Calculated final price: displayPrice - discount',
  `discountPercentage` DECIMAL(5,2) NULL DEFAULT 0,
  `deliveryFeeType` TEXT NOT NULL DEFAULT 'fixed',
  `deliveryFee` DECIMAL(10,2) NOT NULL DEFAULT 50,
  `deliveryCoverageZones` TEXT NULL,
  `marketingEnabled` TINYINT(1) NULL DEFAULT 0,
  `marketingCommissionType` VARCHAR(255) NOT NULL DEFAULT 'flat',
  `marketingCommissionPercentage` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `marketingCommission` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `marketingDuration` INT NOT NULL DEFAULT 30,
  `marketingStartDate` DATETIME NULL,
  `marketingEndDate` DATETIME NULL,
  `isAvailable` TINYINT(1) NOT NULL DEFAULT 1,
  `availabilityDays` JSON NULL COMMENT 'Stores weekly schedule: [{day: "Monday", available: true, from: "08:00", to: "17:00"}]',
  `availabilityMode` TEXT NOT NULL DEFAULT 'AUTO' COMMENT 'Manual status override: AUTO follows schedule, OPEN forces open, CLOSED forces closed',
  `coverImage` VARCHAR(255) NULL DEFAULT '/uploads/default-service.jpg',
  `isFeatured` TINYINT(1) NOT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Services_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_Services_addedBy` FOREIGN KEY (`addedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Services_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `Category` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Services_subcategoryId` FOREIGN KEY (`subcategoryId`) REFERENCES `Subcategory` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Service model table';


-- --------------------------------------------------------
-- Model: ServiceImage
-- --------------------------------------------------------
-- Table: ServiceImages
DROP TABLE IF EXISTS `ServiceImages`;
CREATE TABLE `ServiceImages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `imageUrl` VARCHAR(255) NOT NULL,
  `isThumbnail` TINYINT(1) NOT NULL DEFAULT 0,
  `serviceId` INT NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ServiceImages_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ServiceImage model table';


-- --------------------------------------------------------
-- Model: HeroPromotion
-- --------------------------------------------------------
-- Table: HeroPromotions
DROP TABLE IF EXISTS `HeroPromotions`;
CREATE TABLE `HeroPromotions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `sellerId` INT NULL,
  `productIds` TEXT NULL,
  `fastFoodIds` TEXT NULL,
  `promoType` VARCHAR(255) NOT NULL DEFAULT 'product',
  `bannerLocation` TEXT NOT NULL DEFAULT '["homepage"]',
  `status` VARCHAR(255) NOT NULL DEFAULT 'pending_payment',
  `paymentStatus` VARCHAR(255) NOT NULL DEFAULT 'unpaid',
  `amount` DOUBLE NOT NULL DEFAULT 0,
  `durationDays` INT NOT NULL DEFAULT 7,
  `slotsCount` INT NOT NULL DEFAULT 1,
  `startAt` DATETIME NULL,
  `endAt` DATETIME NULL,
  `approvedBy` INT NULL,
  `notes` TEXT NULL,
  `paymentProofUrl` TEXT NULL,
  `title` VARCHAR(255) NULL,
  `subtitle` VARCHAR(255) NULL,
  `customImageUrl` TEXT NULL,
  `targetUrl` TEXT NULL,
  `ctaText` VARCHAR(255) NULL,
  `eyebrow` VARCHAR(255) NULL,
  `isSystem` TINYINT(1) NULL DEFAULT 0,
  `isDefault` TINYINT(1) NULL DEFAULT 0,
  `fallbackLocation` TEXT NULL,
  `priority` INT NULL DEFAULT 0,
  `trustPoints` TEXT NULL,
  `videoUrl` TEXT NULL,
  `videoType` VARCHAR(255) NULL DEFAULT 'background',
  `videoAutoplay` TINYINT(1) NULL DEFAULT 1,
  `videoLoop` TINYINT(1) NULL DEFAULT 1,
  `videoMuted` TINYINT(1) NULL DEFAULT 1,
  `mediaMode` VARCHAR(255) NULL DEFAULT 'image',
  `scheduleType` VARCHAR(255) NULL DEFAULT 'continuous',
  `recurringDays` TEXT NULL,
  `specificDates` TEXT NULL,
  `timeSlotStart` VARCHAR(255) NULL,
  `timeSlotEnd` VARCHAR(255) NULL,
  `timezone` VARCHAR(255) NULL DEFAULT 'Africa/Nairobi',
  `dateTimeMode` VARCHAR(255) NULL DEFAULT 'same',
  `dateSpecificTimes` TEXT NULL,
  `impressions` INT NOT NULL DEFAULT 0,
  `clicks` INT NOT NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='HeroPromotion model table';


-- --------------------------------------------------------
-- Model: PromoCode
-- --------------------------------------------------------
-- Table: promo_codes
DROP TABLE IF EXISTS `promo_codes`;
CREATE TABLE `promo_codes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(255) NOT NULL,
  `discountPercentage` FLOAT NOT NULL,
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `autoApply` TINYINT(1) NULL DEFAULT 0,
  `orderType` VARCHAR(255) NULL DEFAULT 'all',
  `createdBy` INT NULL,
  `validFrom` DATETIME NULL,
  `validUntil` DATETIME NULL,
  `targetAudience` TEXT NULL DEFAULT 'all',
  `applicableProductIds` JSON NULL,
  `minOrderValue` FLOAT NULL DEFAULT 0,
  `maxDiscountAmount` FLOAT NULL,
  `maxUsageLimit` INT NULL,
  `usageCount` INT NULL DEFAULT 0,
  `minUserOrderCount` INT NULL,
  `minUserLifetimeSpend` FLOAT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PromoCode model table';


-- --------------------------------------------------------
-- Model: Campaign
-- --------------------------------------------------------
-- Table: campaigns
DROP TABLE IF EXISTS `campaigns`;
CREATE TABLE `campaigns` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'draft',
  `startDate` DATETIME NOT NULL,
  `endDate` DATETIME NOT NULL,
  `budget` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `targetAudience` VARCHAR(500) NOT NULL,
  `platforms` JSON NULL,
  `createdBy` INT NOT NULL,
  `approvedBy` INT NULL,
  `feedback` TEXT NULL,
  `creative` JSON NULL,
  `metrics` JSON NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_campaigns_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_campaigns_approvedBy` FOREIGN KEY (`approvedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Campaign model table';


-- --------------------------------------------------------
-- Model: Referral
-- --------------------------------------------------------
-- Table: Referrals
DROP TABLE IF EXISTS `Referrals`;
CREATE TABLE `Referrals` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `referrerId` INT NOT NULL,
  `referredUserId` INT NOT NULL,
  `referralCode` VARCHAR(255) NOT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `rewardEarned` FLOAT NULL DEFAULT 0,
  `firstOrderCompleted` TINYINT(1) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Referrals_referrerId` FOREIGN KEY (`referrerId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Referrals_referredUserId` FOREIGN KEY (`referredUserId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Referral model table';


-- --------------------------------------------------------
-- Model: ReferralTracking
-- --------------------------------------------------------
-- Table: ReferralTracking
DROP TABLE IF EXISTS `ReferralTracking`;
CREATE TABLE `ReferralTracking` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `referrerId` INT NOT NULL,
  `referredUserId` INT NULL,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `orderId` INT NULL,
  `referralCode` VARCHAR(255) NOT NULL,
  `clickedAt` DATETIME NULL,
  `convertedAt` DATETIME NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `socialPlatform` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ReferralTracking model table';


-- --------------------------------------------------------
-- Model: MarketingAnalytics
-- --------------------------------------------------------
-- Table: MarketingAnalytics
DROP TABLE IF EXISTS `MarketingAnalytics`;
CREATE TABLE `MarketingAnalytics` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `marketerId` INT NULL,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `platform` VARCHAR(255) NOT NULL,
  `actionType` VARCHAR(255) NOT NULL,
  `userId` INT NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `sessionId` VARCHAR(255) NULL,
  `conversionValue` FLOAT NULL DEFAULT 0,
  `commissionEarned` FLOAT NULL DEFAULT 0,
  `deviceType` VARCHAR(255) NULL,
  `location` VARCHAR(255) NULL,
  `referralCode` VARCHAR(255) NULL,
  `shareUrl` TEXT NULL,
  `metadata` JSON NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_MarketingAnalytics_marketerId` FOREIGN KEY (`marketerId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MarketingAnalytics_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MarketingAnalytics_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MarketingAnalytics_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MarketingAnalytics_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='MarketingAnalytics model table';


-- --------------------------------------------------------
-- Model: Commission
-- --------------------------------------------------------
-- Table: Commission
DROP TABLE IF EXISTS `Commission`;
CREATE TABLE `Commission` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `marketerId` INT NOT NULL,
  `orderId` INT NOT NULL,
  `productId` INT NULL,
  `fastFoodId` INT NULL,
  `serviceId` INT NULL,
  `saleAmount` FLOAT NOT NULL,
  `commissionRate` FLOAT NOT NULL,
  `commissionAmount` FLOAT NOT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `referralCode` VARCHAR(255) NOT NULL,
  `commissionType` TEXT NULL DEFAULT 'full_100',
  `paidAt` DATETIME NULL,
  `pricingMethod` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Commission_marketerId` FOREIGN KEY (`marketerId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Commission_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_Commission_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_Commission_fastFoodId` FOREIGN KEY (`fastFoodId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Commission_serviceId` FOREIGN KEY (`serviceId`) REFERENCES `Services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Commission model table';


-- --------------------------------------------------------
-- Model: DeliveryAgentProfile
-- --------------------------------------------------------
-- Table: DeliveryAgentProfile
DROP TABLE IF EXISTS `DeliveryAgentProfile`;
CREATE TABLE `DeliveryAgentProfile` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NOT NULL,
  `location` VARCHAR(255) NULL COMMENT 'Primary working location/area',
  `availability` TEXT NULL COMMENT 'Work schedule as JSON',
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether agent is currently active',
  `vehicleType` VARCHAR(255) NULL COMMENT 'Type of vehicle (Walking, Bicycle, Motorcycle, etc.)',
  `vehiclePlate` VARCHAR(255) NULL COMMENT 'Vehicle registration/plate number',
  `maxLoadCapacity` FLOAT NULL COMMENT 'Maximum load capacity in kg',
  `currentLocation` TEXT NULL COMMENT 'Current GPS location as JSON {lat, lng, timestamp}',
  `rating` FLOAT NULL DEFAULT 0 COMMENT 'Average rating (0-5)',
  `completedDeliveries` INT NULL DEFAULT 0 COMMENT 'Total number of completed deliveries',
  `totalEarnings` FLOAT NULL DEFAULT 0 COMMENT 'Total earnings from deliveries',
  `licenseNumber` VARCHAR(255) NULL COMMENT 'Driver license number',
  `emergencyContact` VARCHAR(255) NULL COMMENT 'Emergency contact phone number',
  `profilePhoto` VARCHAR(255) NULL COMMENT 'URL to profile photo',
  `idDocument` VARCHAR(255) NULL COMMENT 'URL to ID/License document',
  `backgroundCheckStatus` VARCHAR(255) NULL DEFAULT 'pending',
  `vehicleModel` VARCHAR(255) NULL,
  `vehicleColor` VARCHAR(255) NULL,
  `vehiclePhoto` VARCHAR(255) NULL COMMENT 'URL to vehicle photo',
  `insuranceDocument` VARCHAR(255) NULL COMMENT 'URL to insurance document',
  `insuranceExpiry` DATETIME NULL,
  `inspectionCertificate` VARCHAR(255) NULL COMMENT 'URL to inspection certificate',
  `bankName` VARCHAR(255) NULL,
  `accountNumber` VARCHAR(255) NULL,
  `accountName` VARCHAR(255) NULL,
  `mobileMoneyNumber` VARCHAR(255) NULL,
  `mobileMoneyProvider` VARCHAR(255) NULL,
  `paymentMethod` VARCHAR(255) NULL DEFAULT 'mobile_money',
  `acceptanceRate` FLOAT NULL DEFAULT 100,
  `completionRate` FLOAT NULL DEFAULT 100,
  `onTimeRate` FLOAT NULL DEFAULT 100,
  `preferredZones` TEXT NULL COMMENT 'Array of strings stored as JSON',
  `maxDeliveryDistance` FLOAT NULL DEFAULT 10,
  `notificationSettings` TEXT NULL DEFAULT '{"newOrder":true,"statusUpdate":true,"promotional":false}' COMMENT 'Notification preferences stored as JSON',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_DeliveryAgentProfile_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='DeliveryAgentProfile model table';


-- --------------------------------------------------------
-- Model: Warehouse
-- --------------------------------------------------------
-- Table: Warehouse
DROP TABLE IF EXISTS `Warehouse`;
CREATE TABLE `Warehouse` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL COMMENT 'Warehouse name (e.g., Main Warehouse, Nairobi Central)',
  `code` VARCHAR(20) NULL COMMENT 'Unique warehouse code for identification',
  `address` TEXT NOT NULL COMMENT 'Full physical address',
  `county` VARCHAR(255) NULL COMMENT 'County location',
  `town` VARCHAR(255) NULL COMMENT 'Town/City',
  `landmark` VARCHAR(255) NULL COMMENT 'Nearby landmark for easier location',
  `contactPerson` VARCHAR(255) NULL COMMENT 'Warehouse manager or contact person name',
  `contactPhone` VARCHAR(255) NULL COMMENT 'Contact phone number',
  `contactEmail` VARCHAR(255) NULL COMMENT 'Contact email address',
  `capacity` INT NULL COMMENT 'Storage capacity in cubic meters or items',
  `operatingHours` VARCHAR(255) NULL COMMENT 'Operating hours (e.g., Mon-Fri 8AM-5PM)',
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether warehouse is currently active/operational',
  `notes` TEXT NULL COMMENT 'Additional notes or instructions',
  `lat` DECIMAL(10,8) NULL COMMENT 'Latitude of the warehouse',
  `lng` DECIMAL(11,8) NULL COMMENT 'Longitude of the warehouse',
  `managerId` INT NULL COMMENT 'User ID of the warehouse manager',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Warehouse model table';


-- --------------------------------------------------------
-- Model: PickupStation
-- --------------------------------------------------------
-- Table: PickupStation
DROP TABLE IF EXISTS `PickupStation`;
CREATE TABLE `PickupStation` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `location` TEXT NOT NULL,
  `contactPhone` VARCHAR(255) NULL,
  `operatingHours` VARCHAR(255) NULL,
  `price` FLOAT NULL DEFAULT 0 COMMENT 'Delivery fee to this station',
  `isActive` TINYINT(1) NULL DEFAULT 1,
  `notes` TEXT NULL,
  `lat` DECIMAL(10,8) NULL COMMENT 'Latitude of the pickup station',
  `lng` DECIMAL(11,8) NULL COMMENT 'Longitude of the pickup station',
  `managerId` INT NULL COMMENT 'User ID of the station manager',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PickupStation model table';


-- --------------------------------------------------------
-- Model: WarehouseStock
-- --------------------------------------------------------
-- Table: WarehouseStocks
DROP TABLE IF EXISTS `WarehouseStocks`;
CREATE TABLE `WarehouseStocks` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `productId` INT NOT NULL,
  `warehouseId` INT NOT NULL,
  `quantity` INT NOT NULL DEFAULT 0 COMMENT 'Available stock at this warehouse',
  `reserved` INT NOT NULL DEFAULT 0 COMMENT 'Quantity reserved for pending orders',
  `reorderPoint` INT NULL DEFAULT 5 COMMENT 'Threshold to trigger restock notification',
  `lastRestockedAt` DATETIME NULL COMMENT 'Last restock timestamp',
  `lastRestockedBy` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_WarehouseStocks_productId` FOREIGN KEY (`productId`) REFERENCES `Product` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_WarehouseStocks_warehouseId` FOREIGN KEY (`warehouseId`) REFERENCES `Warehouse` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_WarehouseStocks_lastRestockedBy` FOREIGN KEY (`lastRestockedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='WarehouseStock model table';


-- --------------------------------------------------------
-- Model: DeliveryCharge
-- --------------------------------------------------------
-- Table: DeliveryCharge
DROP TABLE IF EXISTS `DeliveryCharge`;
CREATE TABLE `DeliveryCharge` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `orderId` INT NOT NULL,
  `deliveryTaskId` INT NOT NULL,
  `routeType` VARCHAR(255) NOT NULL,
  `payerType` TEXT NOT NULL DEFAULT 'platform',
  `payerUserId` INT NULL,
  `payeeUserId` INT NULL,
  `grossAmount` FLOAT NOT NULL DEFAULT 0,
  `chargedAmount` FLOAT NOT NULL DEFAULT 0,
  `outstandingAmount` FLOAT NOT NULL DEFAULT 0,
  `agentSharePercent` FLOAT NOT NULL DEFAULT 0,
  `agentAmount` FLOAT NOT NULL DEFAULT 0,
  `platformAmount` FLOAT NOT NULL DEFAULT 0,
  `stationAmount` FLOAT NOT NULL DEFAULT 0,
  `stationId` INT NULL,
  `stationType` TEXT NULL,
  `sellerMerchandisePayout` FLOAT NOT NULL DEFAULT 0,
  `fundingSource` TEXT NOT NULL DEFAULT 'unknown',
  `fundingStatus` TEXT NOT NULL DEFAULT 'quoted',
  `quotedAt` DATETIME NULL,
  `invoicedAt` DATETIME NULL,
  `chargedAt` DATETIME NULL,
  `settledAt` DATETIME NULL,
  `note` TEXT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_DeliveryCharge_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryCharge_deliveryTaskId` FOREIGN KEY (`deliveryTaskId`) REFERENCES `DeliveryTask` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryCharge_payerUserId` FOREIGN KEY (`payerUserId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_DeliveryCharge_payeeUserId` FOREIGN KEY (`payeeUserId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='DeliveryCharge model table';


-- --------------------------------------------------------
-- Model: KnownLocation
-- --------------------------------------------------------
-- Table: KnownLocation
DROP TABLE IF EXISTS `KnownLocation`;
CREATE TABLE `KnownLocation` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `lat` DECIMAL(10,8) NOT NULL,
  `lng` DECIMAL(11,8) NOT NULL,
  `radius` FLOAT NULL DEFAULT 150 COMMENT 'Radius in meters to consider "at" this location',
  `usageCount` INT NULL DEFAULT 1,
  `isVerified` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether it has reached the threshold to be "smart"',
  `category` TEXT NULL DEFAULT 'other',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='KnownLocation model table';


-- --------------------------------------------------------
-- Model: PaymentMethod
-- --------------------------------------------------------
-- Table: payment_methods
DROP TABLE IF EXISTS `payment_methods`;
CREATE TABLE `payment_methods` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(50) NOT NULL COMMENT 'Identifier e.g. mpesa_till, cash_on_delivery, wallet, voucher, bank_transfer',
  `name` VARCHAR(100) NOT NULL COMMENT 'Display title e.g. M-Pesa Buy Goods Till',
  `description` VARCHAR(255) NULL COMMENT 'Customer-facing subtitle or summary',
  `icon` VARCHAR(50) NULL DEFAULT 'Smartphone' COMMENT 'Lucide icon name',
  `type` VARCHAR(50) NULL DEFAULT 'manual_verification' COMMENT 'manual_verification | in_person | internal_balance | automated_gateway',
  `isEnabled` TINYINT(1) NULL DEFAULT 1 COMMENT 'Master toggle for this payment method',
  `displayOrder` INT NULL DEFAULT 0 COMMENT 'Sorting priority on storefront',
  `allowedScopes` JSON NULL COMMENT 'Pages / domains where this method is enabled',
  `minOrderAmount` FLOAT NULL DEFAULT 0 COMMENT 'Minimum cart total required',
  `maxOrderAmount` FLOAT NULL COMMENT 'Maximum cart total allowed (null for no limit)',
  `restrictedCategoryIds` JSON NULL COMMENT 'Category IDs where this payment method is forbidden',
  `allowedRoles` JSON NULL COMMENT 'User roles allowed to use this',
  `paybillOrTill` VARCHAR(50) NULL COMMENT 'Till or Paybill number',
  `accountNumber` VARCHAR(100) NULL COMMENT 'Account number (if paybill/bank)',
  `accountName` VARCHAR(150) NULL COMMENT 'Registered recipient/business/account name to verify on M-Pesa or Bank confirmation prompt',
  `instructions` TEXT NULL COMMENT 'Custom step-by-step instructions shown to buyer',
  `requireProofUpload` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether screenshot / proof of payment upload is required',
  `badgeText` VARCHAR(50) NULL COMMENT 'Optional badge e.g. "Popular", "Instant", "Recommended"',
  `isLocked` TINYINT(1) NULL DEFAULT 0 COMMENT 'If true, cannot be enabled by standard toggles',
  `lockedReason` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PaymentMethod model table';


-- --------------------------------------------------------
-- Model: Refund
-- --------------------------------------------------------
-- Table: Refunds
DROP TABLE IF EXISTS `Refunds`;
CREATE TABLE `Refunds` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `paymentId` INT NOT NULL,
  `orderId` INT NOT NULL,
  `userId` INT NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL COMMENT 'Refund amount (may be partial)',
  `originalAmount` DECIMAL(10,2) NOT NULL COMMENT 'Original payment amount',
  `refundType` TEXT NULL DEFAULT 'full',
  `reason` TEXT NOT NULL COMMENT 'Reason for refund request',
  `status` TEXT NULL DEFAULT 'requested',
  `method` TEXT NULL DEFAULT 'original_payment_method',
  `externalRefundId` VARCHAR(255) NULL COMMENT 'M-Pesa or payment gateway refund ID',
  `requestedBy` INT NOT NULL COMMENT 'User who requested the refund (customer or admin)',
  `approvedBy` INT NULL,
  `processedBy` INT NULL,
  `approvedAt` DATETIME NULL,
  `completedAt` DATETIME NULL,
  `rejectionReason` TEXT NULL,
  `metadata` JSON NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Refunds_paymentId` FOREIGN KEY (`paymentId`) REFERENCES `Payment` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Refunds_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Refunds_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Refunds_requestedBy` FOREIGN KEY (`requestedBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_Refunds_approvedBy` FOREIGN KEY (`approvedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Refunds_processedBy` FOREIGN KEY (`processedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Refund model table';


-- --------------------------------------------------------
-- Model: PaymentRetryQueue
-- --------------------------------------------------------
-- Table: PaymentRetryQueues
DROP TABLE IF EXISTS `PaymentRetryQueues`;
CREATE TABLE `PaymentRetryQueues` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `paymentId` INT NOT NULL,
  `orderId` INT NOT NULL,
  `retryCount` INT NULL DEFAULT 0 COMMENT 'Number of retry attempts made',
  `maxRetries` INT NULL DEFAULT 3 COMMENT 'Maximum retry attempts allowed',
  `nextRetryAt` DATETIME NOT NULL COMMENT 'Next scheduled retry timestamp',
  `status` TEXT NULL DEFAULT 'pending',
  `failureReason` TEXT NULL COMMENT 'Reason for payment failure',
  `lastAttemptAt` DATETIME NULL,
  `lastAttemptError` TEXT NULL,
  `metadata` JSON NULL COMMENT 'Original payment request data for retry',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_PaymentRetryQueues_paymentId` FOREIGN KEY (`paymentId`) REFERENCES `Payment` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentRetryQueues_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PaymentRetryQueue model table';


-- --------------------------------------------------------
-- Model: PaymentReconciliation
-- --------------------------------------------------------
-- Table: PaymentReconciliations
DROP TABLE IF EXISTS `PaymentReconciliations`;
CREATE TABLE `PaymentReconciliations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `paymentId` INT NULL,
  `orderId` INT NULL,
  `transactionId` VARCHAR(255) NOT NULL COMMENT 'External transaction ID (e.g., M-Pesa receipt)',
  `expectedAmount` DECIMAL(10,2) NULL COMMENT 'Expected payment amount',
  `actualAmount` DECIMAL(10,2) NOT NULL COMMENT 'Actual amount received',
  `discrepancyType` TEXT NOT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `notes` TEXT NULL,
  `resolvedBy` INT NULL,
  `resolvedAt` DATETIME NULL,
  `resolutionAction` TEXT NULL,
  `metadata` JSON NULL COMMENT 'Additional investigation data',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_PaymentReconciliations_paymentId` FOREIGN KEY (`paymentId`) REFERENCES `Payment` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentReconciliations_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentReconciliations_resolvedBy` FOREIGN KEY (`resolvedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PaymentReconciliation model table';


-- --------------------------------------------------------
-- Model: PaymentDispute
-- --------------------------------------------------------
-- Table: PaymentDisputes
DROP TABLE IF EXISTS `PaymentDisputes`;
CREATE TABLE `PaymentDisputes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `paymentId` INT NOT NULL,
  `orderId` INT NOT NULL,
  `userId` INT NOT NULL COMMENT 'Customer who raised the dispute',
  `disputeType` TEXT NOT NULL,
  `description` TEXT NOT NULL COMMENT 'Detailed dispute description from customer',
  `status` TEXT NULL DEFAULT 'open',
  `priority` TEXT NULL DEFAULT 'medium',
  `assignedTo` INT NULL COMMENT 'Admin assigned to handle the dispute',
  `resolution` TEXT NULL,
  `resolutionNotes` TEXT NULL,
  `resolvedBy` INT NULL,
  `resolvedAt` DATETIME NULL,
  `evidence` JSON NULL COMMENT 'Attached documents/screenshots URLs',
  `timeline` JSON NULL COMMENT 'Dispute activity timeline',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_PaymentDisputes_paymentId` FOREIGN KEY (`paymentId`) REFERENCES `Payment` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentDisputes_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentDisputes_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentDisputes_assignedTo` FOREIGN KEY (`assignedTo`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_PaymentDisputes_resolvedBy` FOREIGN KEY (`resolvedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PaymentDispute model table';


-- --------------------------------------------------------
-- Model: PlatformTransaction
-- --------------------------------------------------------
-- Table: PlatformTransactions
DROP TABLE IF EXISTS `PlatformTransactions`;
CREATE TABLE `PlatformTransactions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `walletId` INT NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `type` TEXT NOT NULL,
  `sourceType` VARCHAR(255) NOT NULL,
  `referenceId` VARCHAR(255) NULL,
  `description` VARCHAR(255) NULL,
  `metadata` TEXT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_PlatformTransactions_walletId` FOREIGN KEY (`walletId`) REFERENCES `PlatformWallets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='PlatformTransaction model table';


-- --------------------------------------------------------
-- Model: JobOpening
-- --------------------------------------------------------
-- Table: JobOpening
DROP TABLE IF EXISTS `JobOpening`;
CREATE TABLE `JobOpening` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `role` TEXT NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `requirements` TEXT NULL,
  `targetCount` INT NOT NULL DEFAULT 1,
  `status` TEXT NULL DEFAULT 'active',
  `deadline` DATETIME NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_JobOpening_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='JobOpening model table';


-- --------------------------------------------------------
-- Model: SiteVisit
-- --------------------------------------------------------
-- Table: SiteVisit
DROP TABLE IF EXISTS `SiteVisit`;
CREATE TABLE `SiteVisit` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `path` VARCHAR(255) NOT NULL,
  `referrer` VARCHAR(255) NULL,
  `sessionId` VARCHAR(255) NULL,
  `deviceType` VARCHAR(255) NULL,
  `browser` VARCHAR(255) NULL,
  `os` VARCHAR(255) NULL,
  `location` VARCHAR(255) NULL,
  `isUnique` TINYINT(1) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SiteVisit_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SiteVisit model table';


-- --------------------------------------------------------
-- Model: AdminAuditLog
-- --------------------------------------------------------
-- Table: AdminAuditLog
DROP TABLE IF EXISTS `AdminAuditLog`;
CREATE TABLE `AdminAuditLog` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `adminId` INT NOT NULL COMMENT 'ID of the admin who performed the action',
  `adminName` VARCHAR(255) NULL,
  `action` VARCHAR(255) NOT NULL COMMENT 'e.g. FORCE_RESET_PASSWORD, MERGE_ACCOUNTS, FORCE_ORDER_STATUS',
  `targetType` VARCHAR(255) NULL COMMENT 'e.g. User, Order, Product',
  `targetId` VARCHAR(255) NULL COMMENT 'ID of the entity affected',
  `targetName` VARCHAR(255) NULL COMMENT 'Human-readable label of the target',
  `details` JSON NULL COMMENT 'Extra context (before/after state, reason, etc.)',
  `ip` VARCHAR(255) NULL,
  `userAgent` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_AdminAuditLog_adminId` FOREIGN KEY (`adminId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AdminAuditLog model table';


-- --------------------------------------------------------
-- Model: RoleApplication
-- --------------------------------------------------------
-- Table: RoleApplication
DROP TABLE IF EXISTS `RoleApplication`;
CREATE TABLE `RoleApplication` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NULL,
  `guestName` VARCHAR(255) NULL,
  `guestEmail` VARCHAR(255) NULL,
  `guestPhone` VARCHAR(255) NULL,
  `appliedRole` TEXT NOT NULL,
  `status` TEXT NULL DEFAULT 'draft',
  `reason` TEXT NULL,
  `university` VARCHAR(255) NULL,
  `studentId` VARCHAR(255) NULL,
  `nationalIdFrontUrl` VARCHAR(255) NULL,
  `nationalIdBackUrl` VARCHAR(255) NULL,
  `studentIdFrontUrl` VARCHAR(255) NULL,
  `studentIdBackUrl` VARCHAR(255) NULL,
  `referees` JSON NULL,
  `ipAddress` VARCHAR(255) NULL,
  `userAgent` TEXT NULL,
  `reviewedBy` INT NULL,
  `adminNotes` TEXT NULL,
  `reviewedAt` DATETIME NULL,
  `deletedAt` DATETIME NULL,
  `jobOpeningId` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_RoleApplication_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_RoleApplication_reviewedBy` FOREIGN KEY (`reviewedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_RoleApplication_jobOpeningId` FOREIGN KEY (`jobOpeningId`) REFERENCES `JobOpening` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='RoleApplication model table';


-- --------------------------------------------------------
-- Model: ContactMessage
-- --------------------------------------------------------
-- Table: ContactMessages
DROP TABLE IF EXISTS `ContactMessages`;
CREATE TABLE `ContactMessages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `subject` VARCHAR(255) NULL,
  `message` TEXT NOT NULL,
  `userId` INT NULL,
  `status` TEXT NULL DEFAULT 'pending',
  `adminResponse` TEXT NULL,
  `respondedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ContactMessage model table';


-- --------------------------------------------------------
-- Model: ContactReply
-- --------------------------------------------------------
-- Table: ContactReplies
DROP TABLE IF EXISTS `ContactReplies`;
CREATE TABLE `ContactReplies` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `contactMessageId` INT NOT NULL,
  `userId` INT NULL,
  `content` TEXT NOT NULL,
  `isAdminReply` TINYINT(1) NULL DEFAULT 0,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ContactReplies_contactMessageId` FOREIGN KEY (`contactMessageId`) REFERENCES `ContactMessages` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ContactReplies_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ContactReply model table';


-- --------------------------------------------------------
-- Model: SupportMessage
-- --------------------------------------------------------
-- Table: SupportMessages
DROP TABLE IF EXISTS `SupportMessages`;
CREATE TABLE `SupportMessages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `senderId` INT NOT NULL,
  `receiverId` INT NOT NULL,
  `subject` VARCHAR(255) NULL,
  `message` TEXT NOT NULL,
  `isRead` TINYINT(1) NULL DEFAULT 0,
  `type` TEXT NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SupportMessages_senderId` FOREIGN KEY (`senderId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_SupportMessages_receiverId` FOREIGN KEY (`receiverId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SupportMessage model table';


-- --------------------------------------------------------
-- Model: BlogPost
-- --------------------------------------------------------
-- Table: BlogPost
DROP TABLE IF EXISTS `BlogPost`;
CREATE TABLE `BlogPost` (
  `id` TEXT NULL,
  `title` VARCHAR(255) NOT NULL COMMENT 'Blog post title',
  `slug` VARCHAR(255) NOT NULL COMMENT 'URL-friendly slug',
  `featuredImage` VARCHAR(500) NULL COMMENT 'Featured image URL',
  `authorName` VARCHAR(100) NOT NULL COMMENT 'Author display name',
  `authorAvatar` VARCHAR(500) NULL COMMENT 'Author avatar/profile image URL',
  `readingTime` INT NULL DEFAULT 5 COMMENT 'Estimated reading time in minutes',
  `summary` TEXT NOT NULL COMMENT 'Brief summary/excerpt for card display',
  `content` TEXT NOT NULL COMMENT 'Full blog post content (HTML supported)',
  `status` TEXT NULL DEFAULT 'draft' COMMENT 'Publication status',
  `publishedAt` DATETIME NULL COMMENT 'Date/time when published',
  `isFeatured` TINYINT(1) NULL DEFAULT 0 COMMENT 'Show as featured post',
  `metaTitle` VARCHAR(255) NULL COMMENT 'SEO meta title',
  `metaDescription` VARCHAR(500) NULL COMMENT 'SEO meta description',
  `category` VARCHAR(100) NULL COMMENT 'Blog category',
  `tags` JSON NULL COMMENT 'Array of tags',
  `viewCount` INT NULL DEFAULT 0 COMMENT 'Number of views',
  `createdBy` TEXT NOT NULL COMMENT 'Admin user who created this post',
  `updatedBy` TEXT NULL COMMENT 'Admin user who last updated this post',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BlogPost_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_BlogPost_updatedBy` FOREIGN KEY (`updatedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BlogPost model table';


-- --------------------------------------------------------
-- Model: BlogComment
-- --------------------------------------------------------
-- Table: BlogComment
DROP TABLE IF EXISTS `BlogComment`;
CREATE TABLE `BlogComment` (
  `id` TEXT NULL,
  `blogPostId` TEXT NOT NULL COMMENT 'Blog post this comment belongs to',
  `userId` TEXT NULL COMMENT 'User who made the comment (null for anonymous)',
  `authorName` VARCHAR(100) NOT NULL COMMENT 'Commenter''s name',
  `authorEmail` VARCHAR(255) NULL COMMENT 'Commenter''s email (optional)',
  `content` TEXT NOT NULL COMMENT 'Comment text',
  `status` TEXT NULL DEFAULT 'approved' COMMENT 'Moderation status',
  `parentId` TEXT NULL COMMENT 'Parent comment for replies',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BlogComment_blogPostId` FOREIGN KEY (`blogPostId`) REFERENCES `BlogPost` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_BlogComment_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_BlogComment_parentId` FOREIGN KEY (`parentId`) REFERENCES `BlogComment` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BlogComment model table';


-- --------------------------------------------------------
-- Model: BlogLike
-- --------------------------------------------------------
-- Table: BlogLike
DROP TABLE IF EXISTS `BlogLike`;
CREATE TABLE `BlogLike` (
  `id` TEXT NULL,
  `blogPostId` TEXT NOT NULL COMMENT 'Blog post that was liked',
  `userId` TEXT NULL COMMENT 'User who liked (null for anonymous)',
  `ipAddress` VARCHAR(45) NULL COMMENT 'IP address for anonymous likes',
  `userAgent` VARCHAR(500) NULL COMMENT 'Browser user agent',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BlogLike_blogPostId` FOREIGN KEY (`blogPostId`) REFERENCES `BlogPost` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_BlogLike_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BlogLike model table';


-- --------------------------------------------------------
-- Model: BlogRating
-- --------------------------------------------------------
-- Table: BlogRating
DROP TABLE IF EXISTS `BlogRating`;
CREATE TABLE `BlogRating` (
  `id` TEXT NULL,
  `blogPostId` TEXT NOT NULL COMMENT 'Blog post that was rated',
  `userId` TEXT NULL COMMENT 'User who rated (null for anonymous)',
  `rating` INT NOT NULL COMMENT 'Rating value (1-5 stars)',
  `ipAddress` VARCHAR(45) NULL COMMENT 'IP address for anonymous ratings',
  `visitorId` VARCHAR(100) NULL COMMENT 'Anonymous browser visitor ID',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BlogRating_blogPostId` FOREIGN KEY (`blogPostId`) REFERENCES `BlogPost` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_BlogRating_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BlogRating model table';


-- --------------------------------------------------------
-- Model: AboutPage
-- --------------------------------------------------------
-- Table: AboutPage
DROP TABLE IF EXISTS `AboutPage`;
CREATE TABLE `AboutPage` (
  `id` TEXT NULL,
  `brandStory` TEXT NULL COMMENT 'Company brand story',
  `vision` TEXT NULL COMMENT 'Company vision',
  `mission` TEXT NULL COMMENT 'Company mission',
  `values` TEXT NULL COMMENT 'Company core values',
  `additionalInfo` TEXT NULL COMMENT 'Additional company information',
  `createdBy` INT NOT NULL COMMENT 'Admin user who created this content',
  `updatedBy` INT NULL COMMENT 'Admin user who last updated this content',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_AboutPage_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_AboutPage_updatedBy` FOREIGN KEY (`updatedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='AboutPage model table';


-- --------------------------------------------------------
-- Model: TeamMember
-- --------------------------------------------------------
-- Table: TeamMember
DROP TABLE IF EXISTS `TeamMember`;
CREATE TABLE `TeamMember` (
  `id` TEXT NULL,
  `name` VARCHAR(150) NOT NULL COMMENT 'Team member full name',
  `position` VARCHAR(150) NOT NULL COMMENT 'Team member job position/title',
  `description` TEXT NULL COMMENT 'Team member bio or description',
  `photo` TEXT NULL COMMENT 'Team member photo URL or base64',
  `order` INT NULL DEFAULT 0 COMMENT 'Display order of team members',
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether to display this team member',
  `createdBy` TEXT NULL COMMENT 'Admin user who created this team member',
  `updatedBy` TEXT NULL COMMENT 'Admin user who last updated this team member',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='TeamMember model table';


-- --------------------------------------------------------
-- Model: ContactPage
-- --------------------------------------------------------
-- Table: ContactPage
DROP TABLE IF EXISTS `ContactPage`;
CREATE TABLE `ContactPage` (
  `id` TEXT NULL,
  `pageTitle` VARCHAR(255) NULL DEFAULT 'Get In Touch' COMMENT 'Contact page main title',
  `pageSubtitle` TEXT NULL COMMENT 'Contact page subtitle/description',
  `email` VARCHAR(255) NULL COMMENT 'Contact email address',
  `phone` VARCHAR(50) NULL COMMENT 'Contact phone number',
  `location` VARCHAR(255) NULL COMMENT 'General location (deprecated - use city/country)',
  `availabilityText` TEXT NULL COMMENT 'Availability status text',
  `country` VARCHAR(100) NULL COMMENT 'Country name',
  `city` VARCHAR(100) NULL COMMENT 'City or town name',
  `address` VARCHAR(255) NULL COMMENT 'Street address or area',
  `latitude` VARCHAR(50) NULL COMMENT 'GPS latitude coordinate',
  `longitude` VARCHAR(50) NULL COMMENT 'GPS longitude coordinate',
  `socialMediaLinks` JSON NULL COMMENT 'Array of social media links with platform, name, value, type',
  `responseTimeText` VARCHAR(255) NULL DEFAULT 'I typically respond within 1-2 business days.' COMMENT 'Response time message',
  `googleMapsEmbedUrl` TEXT NULL COMMENT 'Google Maps embed URL',
  `createdBy` TEXT NOT NULL COMMENT 'Admin user who created this content',
  `updatedBy` TEXT NULL COMMENT 'Admin user who last updated this content',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ContactPage_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_ContactPage_updatedBy` FOREIGN KEY (`updatedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='ContactPage model table';


-- --------------------------------------------------------
-- Model: Plan
-- --------------------------------------------------------
-- Table: Plan
DROP TABLE IF EXISTS `Plan`;
CREATE TABLE `Plan` (
  `benefitPackageId` INT NULL,
  `id` INT NOT NULL AUTO_INCREMENT,
  `creatorId` INT NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `type` TEXT NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'Draft',
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `billingCycle` TEXT NULL,
  `currency` VARCHAR(255) NOT NULL DEFAULT 'KES',
  `gracePeriodDays` INT NOT NULL DEFAULT 3,
  `trialPeriodDays` INT NOT NULL DEFAULT 0,
  `isVisible` TINYINT(1) NOT NULL DEFAULT 1,
  `templateSchedule` JSON NULL,
  `imageUrl` VARCHAR(255) NULL,
  `tags` JSON NULL,
  `firstPublishedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Plan_benefitPackageId` FOREIGN KEY (`benefitPackageId`) REFERENCES `BenefitPackage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Plan_creatorId` FOREIGN KEY (`creatorId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Plan model table';


-- --------------------------------------------------------
-- Model: Feature
-- --------------------------------------------------------
-- Table: Feature
DROP TABLE IF EXISTS `Feature`;
CREATE TABLE `Feature` (
  `code` VARCHAR(255) NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `category` TEXT NOT NULL,
  `allowedTypes` JSON NULL COMMENT 'Array of plan types that can use this feature (e.g. ["meal", "seller"]). Null means all types allowed.',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Feature model table';


-- --------------------------------------------------------
-- Model: BenefitPackage
-- --------------------------------------------------------
-- Table: BenefitPackage
DROP TABLE IF EXISTS `BenefitPackage`;
CREATE TABLE `BenefitPackage` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `type` VARCHAR(255) NOT NULL DEFAULT 'standard',
  `isActive` TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Soft-disable: inactive packages are hidden from customers but preserved for historical plans',
  `createdBy` INT NULL COMMENT 'Admin user who created this package',
  `updatedBy` INT NULL COMMENT 'Admin user who last updated this package',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_BenefitPackage_createdBy` FOREIGN KEY (`createdBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_BenefitPackage_updatedBy` FOREIGN KEY (`updatedBy`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='BenefitPackage model table';


-- --------------------------------------------------------
-- Model: Benefit
-- --------------------------------------------------------
-- Table: Benefit
DROP TABLE IF EXISTS `Benefit`;
CREATE TABLE `Benefit` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `planId` INT NULL,
  `packageId` INT NULL,
  `featureCode` VARCHAR(255) NOT NULL,
  `limitType` TEXT NOT NULL,
  `featureName` VARCHAR(255) NULL COMMENT 'Cached feature name for display (denormalized for performance)',
  `description` TEXT NULL COMMENT 'Short description of what this benefit provides',
  `category` VARCHAR(255) NULL COMMENT 'Cached category for filtering (denormalized from Feature)',
  `adminNotes` TEXT NULL COMMENT 'Internal notes for admin reference only',
  `customerDescription` TEXT NULL COMMENT 'Customer-facing description shown in UI',
  `value` JSON NOT NULL,
  `startDate` DATETIME NULL,
  `endDate` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Benefit_planId` FOREIGN KEY (`planId`) REFERENCES `Plan` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_Benefit_packageId` FOREIGN KEY (`packageId`) REFERENCES `BenefitPackage` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_Benefit_featureCode` FOREIGN KEY (`featureCode`) REFERENCES `Feature` (`code`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Benefit model table';


-- --------------------------------------------------------
-- Model: Subscription
-- --------------------------------------------------------
-- Table: Subscription
DROP TABLE IF EXISTS `Subscription`;
CREATE TABLE `Subscription` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT NULL,
  `planId` INT NULL,
  `status` TEXT NOT NULL DEFAULT 'Pending',
  `startDate` DATETIME NOT NULL,
  `expiryDate` DATETIME NOT NULL,
  `renewalDate` DATETIME NOT NULL,
  `pausedAt` DATETIME NULL,
  `autoRenew` TINYINT(1) NOT NULL DEFAULT 1,
  `customPrice` FLOAT NULL,
  `costProjectionSnapshot` JSON NULL COMMENT 'Stores the pre-calculated cost breakdown table data including delivery fees, benefits, and totals',
  `guestName` VARCHAR(255) NULL,
  `guestEmail` VARCHAR(255) NULL,
  `guestPhone` VARCHAR(255) NULL,
  `guestDeliveryAddress` TEXT NULL,
  `guestManageToken` VARCHAR(255) NULL,
  `guestManageTokenExpiresAt` DATETIME NULL COMMENT 'Expiration timestamp for guest access token',
  `totalRefunded` FLOAT NOT NULL DEFAULT 0 COMMENT 'Accumulated refunded amount for this subscription across skips and cancellations',
  `lastPlanChangeAt` DATETIME NULL COMMENT 'Timestamp of last upgrade/downgrade to enforce anti-churn cooling periods',
  `activatedAt` DATETIME NULL COMMENT 'When subscription was activated after payment verification',
  `cancelledAt` DATETIME NULL COMMENT 'When subscription was cancelled',
  `cancellationReason` TEXT NULL COMMENT 'Reason for subscription cancellation',
  `cancelledBy` VARCHAR(50) NULL COMMENT 'Who cancelled the subscription: customer, admin, or system',
  `renewalRetryCount` INT NOT NULL DEFAULT 0 COMMENT 'Number of consecutive failed auto-renewal attempts. Reset to 0 on successful renewal.',
  `lastRenewalAttemptAt` DATETIME NULL COMMENT 'Timestamp of the most recent renewal attempt (successful or failed)',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_Subscription_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_Subscription_planId` FOREIGN KEY (`planId`) REFERENCES `Plan` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Subscription model table';


-- --------------------------------------------------------
-- Model: SubscriptionUsage
-- --------------------------------------------------------
-- Table: SubscriptionUsage
DROP TABLE IF EXISTS `SubscriptionUsage`;
CREATE TABLE `SubscriptionUsage` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `subscriptionId` INT NOT NULL,
  `featureCode` VARCHAR(255) NOT NULL,
  `quantityUsed` INT NOT NULL DEFAULT 0,
  `quantityLimit` INT NOT NULL DEFAULT 0,
  `lastResetDate` DATETIME NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SubscriptionUsage_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_SubscriptionUsage_featureCode` FOREIGN KEY (`featureCode`) REFERENCES `Feature` (`code`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SubscriptionUsage model table';


-- --------------------------------------------------------
-- Model: MealSchedule
-- --------------------------------------------------------
-- Table: MealSchedule
DROP TABLE IF EXISTS `MealSchedule`;
CREATE TABLE `MealSchedule` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `subscriptionId` INT NOT NULL,
  `dayOfWeek` TEXT NOT NULL,
  `mealTimeType` TEXT NOT NULL,
  `preferredTime` VARCHAR(5) NOT NULL,
  `pickupStationId` INT NULL,
  `deliveryAddress` TEXT NULL,
  `preferredFastFoodItemId` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_MealSchedule_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_MealSchedule_pickupStationId` FOREIGN KEY (`pickupStationId`) REFERENCES `PickupStation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MealSchedule_preferredFastFoodItemId` FOREIGN KEY (`preferredFastFoodItemId`) REFERENCES `FastFoods` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='MealSchedule model table';


-- --------------------------------------------------------
-- Model: MealOccurrence
-- --------------------------------------------------------
-- Table: MealOccurrence
DROP TABLE IF EXISTS `MealOccurrence`;
CREATE TABLE `MealOccurrence` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `subscriptionId` INT NOT NULL,
  `mealScheduleId` INT NOT NULL,
  `date` DATETIME NOT NULL,
  `preferredTime` VARCHAR(10) NULL,
  `mealTimeType` VARCHAR(20) NULL,
  `status` TEXT NOT NULL DEFAULT 'scheduled',
  `orderId` INT NULL,
  `deliveryAddress` TEXT NULL,
  `pickupStationId` INT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_MealOccurrence_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_MealOccurrence_mealScheduleId` FOREIGN KEY (`mealScheduleId`) REFERENCES `MealSchedule` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_MealOccurrence_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_MealOccurrence_pickupStationId` FOREIGN KEY (`pickupStationId`) REFERENCES `PickupStation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='MealOccurrence model table';


-- --------------------------------------------------------
-- Model: SubscriptionInvoice
-- --------------------------------------------------------
-- Table: SubscriptionInvoice
DROP TABLE IF EXISTS `SubscriptionInvoice`;
CREATE TABLE `SubscriptionInvoice` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `subscriptionId` INT NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'pending',
  `paymentReference` VARCHAR(255) NULL,
  `paymentMethod` TEXT NOT NULL,
  `dueDate` DATETIME NOT NULL,
  `paidAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SubscriptionInvoice_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SubscriptionInvoice model table';


-- --------------------------------------------------------
-- Model: SubscriptionEvent
-- --------------------------------------------------------
-- Table: SubscriptionEvent
DROP TABLE IF EXISTS `SubscriptionEvent`;
CREATE TABLE `SubscriptionEvent` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `subscriptionId` INT NOT NULL,
  `userId` INT NOT NULL,
  `eventType` VARCHAR(255) NOT NULL,
  `oldPlanId` INT NULL,
  `newPlanId` INT NULL,
  `performedBy` INT NOT NULL,
  `reason` TEXT NULL,
  `metadata` JSON NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_SubscriptionEvent_subscriptionId` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_SubscriptionEvent_userId` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `fk_SubscriptionEvent_oldPlanId` FOREIGN KEY (`oldPlanId`) REFERENCES `Plan` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_SubscriptionEvent_newPlanId` FOREIGN KEY (`newPlanId`) REFERENCES `Plan` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_SubscriptionEvent_performedBy` FOREIGN KEY (`performedBy`) REFERENCES `User` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='SubscriptionEvent model table';


-- --------------------------------------------------------
-- Model: VoucherPackage
-- --------------------------------------------------------
-- Table: voucher_packages
DROP TABLE IF EXISTS `voucher_packages`;
CREATE TABLE `voucher_packages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(255) NOT NULL COMMENT 'Unique identifier code/slug for the package, e.g., SAVER1000',
  `name` VARCHAR(255) NOT NULL COMMENT 'Display name, e.g., Campus Super Saver',
  `description` TEXT NULL COMMENT 'Marketing description and terms',
  `purchasePrice` FLOAT NOT NULL COMMENT 'Price in KES the customer pays, e.g., 1000',
  `spendingValue` FLOAT NOT NULL COMMENT 'Redeemable shopping credit value in KES, e.g., 1100',
  `bonusRate` FLOAT NOT NULL DEFAULT 0 COMMENT 'Calculated bonus percentage: ((spendingValue - purchasePrice) / purchasePrice) * 100',
  `validityDays` INT NOT NULL DEFAULT 30 COMMENT 'Days the voucher remains valid after purchase',
  `fixedExpiryDate` DATETIME NULL COMMENT 'Optional hard seasonal expiration cutoff date',
  `applicableScope` TEXT NULL DEFAULT 'all' COMMENT 'Categories where this voucher can be spent',
  `minOrderValue` FLOAT NULL DEFAULT 0 COMMENT 'Minimum order total required to use this voucher (0 = no minimum)',
  `maxPurchasePerUser` INT NULL COMMENT 'Maximum vouchers of this package a single customer can buy (null = unlimited)',
  `totalQuota` INT NULL COMMENT 'Total vouchers available for sale in this batch (null = unlimited)',
  `soldCount` INT NULL DEFAULT 0 COMMENT 'Number of vouchers sold so far',
  `badgeText` VARCHAR(255) NULL COMMENT 'Badge text shown on card, e.g., "+10% Free", "Most Popular"',
  `cardTheme` VARCHAR(255) NULL DEFAULT 'indigo' COMMENT 'Card visual theme: indigo, emerald, amber, purple, rose, cyan',
  `isActive` TINYINT(1) NULL DEFAULT 1 COMMENT 'Whether this package is currently available for purchase',
  `createdBy` INT NULL COMMENT 'Admin User ID who created the package',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='VoucherPackage model table';


-- --------------------------------------------------------
-- Model: Voucher
-- --------------------------------------------------------
-- Table: vouchers
DROP TABLE IF EXISTS `vouchers`;
CREATE TABLE `vouchers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(255) NOT NULL COMMENT 'Unique human-readable redemption code, e.g., COM-8K2Q-9PQ4',
  `voucherPackageId` INT NULL COMMENT 'Associated VoucherPackage ID (null if direct admin-issued)',
  `userId` INT NULL COMMENT 'Owner User ID if registered, null if guest',
  `buyerName` VARCHAR(255) NOT NULL COMMENT 'Name of the buyer',
  `buyerEmail` VARCHAR(255) NOT NULL COMMENT 'Email of the buyer',
  `buyerPhone` VARCHAR(255) NOT NULL COMMENT 'Phone number of the buyer',
  `isGift` TINYINT(1) NULL DEFAULT 0 COMMENT 'Whether this voucher was purchased as a gift for someone else',
  `recipientName` VARCHAR(255) NULL COMMENT 'Name of gift recipient',
  `recipientEmail` VARCHAR(255) NULL COMMENT 'Email of gift recipient',
  `recipientPhone` VARCHAR(255) NULL COMMENT 'Phone of gift recipient',
  `giftMessage` TEXT NULL COMMENT 'Personalized gift message',
  `purchasePrice` FLOAT NOT NULL DEFAULT 0 COMMENT 'Actual amount paid for this voucher (0 if complimentary admin issue)',
  `initialValue` FLOAT NOT NULL COMMENT 'Starting spendable balance in KES, e.g., 1100',
  `currentBalance` FLOAT NOT NULL COMMENT 'Remaining spendable balance in KES',
  `currency` VARCHAR(255) NULL DEFAULT 'KES',
  `applicableScope` TEXT NULL DEFAULT 'all' COMMENT 'Allowed categories for this voucher',
  `minOrderValue` FLOAT NULL DEFAULT 0 COMMENT 'Minimum order amount required to apply this voucher',
  `purchasedAt` DATETIME NOT NULL,
  `validFrom` DATETIME NULL COMMENT 'Optional: Date when voucher becomes usable. If null, usable immediately.',
  `expiresAt` DATETIME NOT NULL COMMENT 'Expiration timestamp',
  `status` TEXT NULL DEFAULT 'active' COMMENT 'Current lifecycle state of the voucher',
  `paymentStatus` TEXT NULL DEFAULT 'completed' COMMENT 'Payment status of the voucher purchase',
  `paymentMethod` VARCHAR(255) NULL DEFAULT 'mpesa' COMMENT 'mpesa, wallet, admin_issued, etc.',
  `paymentReference` VARCHAR(255) NULL COMMENT 'Transaction receipt reference, e.g., M-Pesa receipt number',
  `lastUsedAt` DATETIME NULL COMMENT 'Timestamp when this voucher was last redeemed',
  `revokedReason` TEXT NULL COMMENT 'Reason if voucher was revoked or cancelled by admin',
  `revokedAt` DATETIME NULL,
  `revokedBy` INT NULL COMMENT 'Admin User ID who revoked the voucher',
  `redemptionOtp` VARCHAR(10) NULL COMMENT 'Active 6-digit OTP code required to redeem this voucher at checkout',
  `redemptionOtpExpiresAt` DATETIME NULL COMMENT 'Expiration timestamp for the active redemption OTP',
  `paymentProofUrl` VARCHAR(255) NULL COMMENT 'URL of uploaded manual payment screenshot for admin verification',
  `paymentVerificationStatus` VARCHAR(50) NULL DEFAULT 'not_required' COMMENT 'Admin verification status for manual payment: not_required | pending | approved | rejected',
  `paymentVerifiedAt` DATETIME NULL,
  `paymentVerifiedBy` INT NULL COMMENT 'Admin User ID who verified the payment',
  `paymentRejectionReason` TEXT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_vouchers_voucherPackageId` FOREIGN KEY (`voucherPackageId`) REFERENCES `voucher_packages` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Voucher model table';


-- --------------------------------------------------------
-- Model: VoucherRedemption
-- --------------------------------------------------------
-- Table: voucher_redemptions
DROP TABLE IF EXISTS `voucher_redemptions`;
CREATE TABLE `voucher_redemptions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `voucherId` INT NOT NULL COMMENT 'ID of the redeemed voucher',
  `orderId` INT NULL COMMENT 'ID of the Order where the voucher was used (null for adjustments)',
  `orderNumber` VARCHAR(255) NULL COMMENT 'Order checkout tracking number',
  `type` TEXT NULL DEFAULT 'redemption' COMMENT 'Ledger entry type',
  `amount` FLOAT NOT NULL COMMENT 'Amount deducted (positive for spend, positive for refund restoration)',
  `previousBalance` FLOAT NOT NULL COMMENT 'Voucher balance immediately before this transaction',
  `newBalance` FLOAT NOT NULL COMMENT 'Voucher balance immediately after this transaction',
  `performedBy` VARCHAR(255) NULL COMMENT 'User ID, Admin ID, or actor label who initiated this action',
  `notes` TEXT NULL COMMENT 'Audit notes or description',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_voucher_redemptions_voucherId` FOREIGN KEY (`voucherId`) REFERENCES `vouchers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_voucher_redemptions_orderId` FOREIGN KEY (`orderId`) REFERENCES `Order` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='VoucherRedemption model table';


-- --------------------------------------------------------
-- End of Migration
-- --------------------------------------------------------

SET FOREIGN_KEY_CHECKS = 1;
-- Migration completed successfully!
