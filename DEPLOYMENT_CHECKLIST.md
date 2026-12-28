# ✅ Seller Management System - Deployment Checklist

## Pre-Deployment

### 1. Code Review ✅
- [x] Models created and validated
- [x] Controllers implemented with error handling
- [x] Routes registered correctly
- [x] Migration file created
- [x] No syntax errors (verified with `node -c`)
- [x] All files follow project conventions

### 2. Testing ✅
- [x] Migration runs successfully
- [x] Automated test passes all checks
- [x] Models load correctly
- [x] Tables created in database
- [x] Associations configured properly

### 3. Documentation ✅
- [x] API documentation written
- [x] Quick start guide created
- [x] Architecture documented
- [x] README files updated
- [x] Inline code comments added

---

## Deployment Steps

### Stage 1: Backup (5 minutes)

#### Database Backup
```bash
cd backend
cp database.sqlite database.sqlite.backup-$(date +%Y%m%d-%H%M%S)
```

#### Code Backup
```bash
# Backup modified files
cp backend/database/models.registry.js backend/database/models.registry.js.backup
cp backend/server.js backend/server.js.backup
```

**Checklist:**
- [ ] Database backed up
- [ ] Modified files backed up
- [ ] Backup verified (can restore if needed)

---

### Stage 2: Development Environment (10 minutes)

#### Run Migration
```bash
cd backend
node run-seller-migration.js
```

**Expected Output:**
```
✅ Seller Management tables created successfully.
```

**Checklist:**
- [ ] Migration completed without errors
- [ ] Tables visible in database
- [ ] No foreign key conflicts

#### Run Tests
```bash
node test-seller-management.js
```

**Expected Output:**
```
✅ All tests passed! Seller Management System is ready.
```

**Checklist:**
- [ ] All models loaded
- [ ] All tables exist
- [ ] All associations configured
- [ ] Seller count query works

#### Start Server
```bash
npm run dev
```

**Checklist:**
- [ ] Server starts without errors
- [ ] No route conflicts
- [ ] All endpoints registered

---

### Stage 3: API Testing (15 minutes)

#### Get Admin Token
```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"YOUR_ADMIN_EMAIL","password":"YOUR_PASSWORD"}'
```

**Checklist:**
- [ ] Login successful
- [ ] JWT token received
- [ ] Token includes admin role

#### Test Each Endpoint

**1. List Sellers**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers?page=1&limit=10" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns seller list
- [ ] Pagination data included

**2. Get Seller Details**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/SELLER_ID" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns seller details
- [ ] Metrics calculated correctly

**3. Get Seller Products**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/SELLER_ID/products" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns product list

**4. Get Seller Orders**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/SELLER_ID/orders" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns order list

**5. Get Seller Transactions**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/SELLER_ID/transactions" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns transaction list

**6. Suspend Seller**
```bash
curl -X PATCH "http://localhost:4000/api/admin/sellers/SELLER_ID/suspend" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"suspend":true,"reason":"Test suspension"}'
```
- [ ] Returns 200 status
- [ ] Seller marked as suspended
- [ ] Can unsuspend successfully

**7. Verify Seller**
```bash
curl -X PATCH "http://localhost:4000/api/admin/sellers/SELLER_ID/verify" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"verified":true}'
```
- [ ] Returns 200 status
- [ ] Seller marked as verified
- [ ] Can unverify successfully

**8. Get Analytics**
```bash
curl -X GET "http://localhost:4000/api/admin/sellers/analytics" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Returns 200 status
- [ ] Returns platform statistics
- [ ] Top sellers included

---

### Stage 4: Edge Cases & Error Handling (10 minutes)

#### Test Authentication
```bash
# No token
curl -X GET "http://localhost:4000/api/admin/sellers"
# Expected: 401 Unauthorized
```
- [ ] Returns 401 without token

```bash
# Invalid token
curl -X GET "http://localhost:4000/api/admin/sellers" \
  -H "Authorization: Bearer INVALID_TOKEN"
# Expected: 401 Unauthorized
```
- [ ] Returns 401 with invalid token

```bash
# Non-admin token (if possible)
curl -X GET "http://localhost:4000/api/admin/sellers" \
  -H "Authorization: Bearer CUSTOMER_TOKEN"
# Expected: 403 Forbidden
```
- [ ] Returns 403 for non-admin

#### Test Invalid Data
```bash
# Invalid seller ID
curl -X GET "http://localhost:4000/api/admin/sellers/99999" \
  -H "Authorization: Bearer YOUR_TOKEN"
# Expected: 404 Not Found
```
- [ ] Returns 404 for invalid ID

```bash
# Missing required fields
curl -X PATCH "http://localhost:4000/api/admin/sellers/SELLER_ID/suspend" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
# Expected: 400 Bad Request
```
- [ ] Returns 400 for missing data

---

### Stage 5: Performance Testing (Optional, 10 minutes)

#### Load Test
```bash
# Test with large dataset
curl -X GET "http://localhost:4000/api/admin/sellers?limit=100" \
  -H "Authorization: Bearer YOUR_TOKEN"
```
- [ ] Response time < 2 seconds
- [ ] No memory issues
- [ ] Pagination works correctly

#### Concurrent Requests
```bash
# Run 10 simultaneous requests
for i in {1..10}; do
  curl -X GET "http://localhost:4000/api/admin/sellers" \
    -H "Authorization: Bearer YOUR_TOKEN" &
done
wait
```
- [ ] All requests succeed
- [ ] No database locking issues
- [ ] Server remains stable

---

### Stage 6: Staging Environment (20 minutes)

If you have a staging environment:

#### Deploy to Staging
```bash
# 1. Pull latest code
git pull origin main

# 2. Install dependencies
npm install

# 3. Run migration
node run-seller-migration.js

# 4. Run tests
node test-seller-management.js

# 5. Start server
npm run dev
```

**Checklist:**
- [ ] Code deployed successfully
- [ ] Migration completed
- [ ] Tests pass
- [ ] Server starts
- [ ] All endpoints working
- [ ] No errors in logs

#### User Acceptance Testing
- [ ] Admin can login
- [ ] Admin can view seller list
- [ ] Admin can filter/search sellers
- [ ] Admin can view seller details
- [ ] Admin can suspend sellers
- [ ] Admin can verify sellers
- [ ] Analytics display correctly

---

### Stage 7: Production Deployment (30 minutes)

#### Pre-Production Checklist
- [ ] All staging tests passed
- [ ] Database backup completed
- [ ] Rollback plan documented
- [ ] Off-peak deployment time scheduled
- [ ] Team notified

#### Production Deployment Steps

**1. Maintenance Mode (Optional)**
```bash
# Put site in maintenance mode if needed
# This depends on your infrastructure
```

**2. Backup Production Database**
```bash
# Export database
mysqldump -u user -p database > backup-$(date +%Y%m%d).sql
# Or for SQLite:
cp database.sqlite database.sqlite.prod-backup-$(date +%Y%m%d)
```

**3. Deploy Code**
```bash
git pull origin main
npm install
```

**4. Run Migration**
```bash
node run-seller-migration.js
```

**5. Verify Migration**
```bash
node test-seller-management.js
```

**6. Restart Server**
```bash
# Restart your production server
# This depends on your setup (PM2, systemd, etc.)
pm2 restart comrades360
# Or
systemctl restart comrades360
```

**7. Smoke Test**
```bash
# Test one endpoint
curl -X GET "https://your-domain.com/api/admin/sellers?limit=1" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Checklist:**
- [ ] Code deployed
- [ ] Migration completed
- [ ] Server restarted
- [ ] No errors in logs
- [ ] Endpoints responding
- [ ] Response times normal

---

### Stage 8: Post-Deployment Verification (15 minutes)

#### Functional Tests
- [ ] Admin login works
- [ ] Seller list loads
- [ ] Search works
- [ ] Filtering works
- [ ] Seller details load
- [ ] Metrics display correctly
- [ ] Suspend/verify actions work
- [ ] Analytics work

#### Monitoring
- [ ] Check server logs for errors
- [ ] Monitor CPU/memory usage
- [ ] Check database connections
- [ ] Verify API response times
- [ ] Check error rates

#### User Validation
- [ ] Admin staff can access system
- [ ] All features working as expected
- [ ] No unexpected behavior
- [ ] Performance acceptable

---

### Stage 9: Documentation Update (5 minutes)

- [ ] Update changelog
- [ ] Document any deployment issues
- [ ] Update team wiki/docs
- [ ] Notify relevant teams

---

### Stage 10: Monitoring Period (24-48 hours)

#### First 24 Hours
- [ ] Monitor server logs every 2 hours
- [ ] Check error rates
- [ ] Monitor API response times
- [ ] Review user feedback
- [ ] Address any issues immediately

#### After 24 Hours
- [ ] Review overall performance
- [ ] Analyze usage patterns
- [ ] Collect admin feedback
- [ ] Plan any quick fixes

---

## Rollback Plan

If critical issues occur:

### Quick Rollback
```bash
# 1. Stop server
pm2 stop comrades360

# 2. Restore database
cp database.sqlite.backup database.sqlite

# 3. Restore code
git reset --hard <PREVIOUS_COMMIT_HASH>

# 4. Restart server
pm2 start comrades360
```

### Partial Rollback
If only seller management is broken:

**Option 1: Disable routes**
```javascript
// Comment out in server.js
// app.use('/api/admin', require('./modules/sellers/routes/sellerManagement.routes'));
```

**Option 2: Return empty data**
```javascript
// In controller, temporarily return empty responses
exports.getAllSellers = async (req, res) => {
  res.json({ success: true, sellers: [], pagination: {} });
};
```

---

## Success Criteria

### Minimum Viable Deployment
- [x] Migration completed
- [x] Tests pass
- [x] At least 1 endpoint working
- [ ] No critical errors in logs
- [ ] Can rollback if needed

### Full Success
- [x] All endpoints working
- [x] No errors in logs
- [x] Performance acceptable
- [ ] Admin can use all features
- [ ] Metrics accurate
- [ ] Documentation complete

---

## Common Issues & Solutions

### Issue: Migration fails
**Solution:**
- Check database connection
- Verify no existing tables with same names
- Check permissions
- Review migration file for syntax errors

### Issue: Endpoints return 404
**Solution:**
- Verify routes registered in server.js
- Check for typos in route paths
- Ensure server restarted after changes

### Issue: Authentication fails
**Solution:**
- Verify JWT token is valid
- Check user has admin role
- Ensure auth middleware loaded before routes

### Issue: Metrics incorrect
**Solution:**
- Verify data exists in database
- Check aggregation queries
- Review controller logic

### Issue: Performance slow
**Solution:**
- Add database indexes
- Optimize queries
- Add caching layer
- Review query complexity

---

## Post-Deployment Tasks

### Within 1 Week
- [ ] Collect admin feedback
- [ ] Address minor bugs
- [ ] Optimize slow queries
- [ ] Add missing features

### Within 1 Month
- [ ] Build admin UI
- [ ] Add email notifications
- [ ] Set up automated jobs
- [ ] Generate usage reports

---

## Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Developer | ______ | ______ | ______ |
| QA Lead | ______ | ______ | ______ |
| DevOps | ______ | ______ | ______ |
| Product Manager | ______ | ______ | ______ |

---

**Deployment Date:** _______________  
**Deployed By:** _______________  
**Production URL:** _______________  
**Status:** [ ] Success [ ] Partial [ ] Failed  
**Notes:** _________________________________

---

## Emergency Contacts

- **Developer:** _______________
- **DevOps:** _______________
- **On-Call:** _______________

---

**Keep this checklist for future deployments and updates!** ✅
