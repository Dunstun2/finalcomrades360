# Comrades360 Job Recruitment Framework Implementation

This document describes the enhanced job recruitment system based on the Comrades360 Job Recruitment Framework.

## Database Schema

### JobOpening Model - Enhanced Fields

The JobOpening table now includes all fields required by the framework:

| Field | Type | Description |
|-------|------|-------------|
| **Basic Info** | | |
| id | INTEGER | Primary key |
| role | STRING | seller, driver, marketer, customer_care, etc. |
| title | STRING | Job title |
| imageUrl | STRING | Cover image (required) |
| status | STRING | active, closed, filled |
| deadline | DATE | Application deadline |
| createdBy | INTEGER | Admin who created the opening |
| **Job Details** | | |
| jobDescription | TEXT | What the person will be doing |
| description | TEXT | Legacy field (can be used for summary) |
| responsibilities | TEXT | JSON array of specific duties |
| requirements | TEXT | Legacy field (general requirements) |
| **Qualifications** | | |
| qualifications | TEXT | Academic or professional requirements |
| skillsRequired | TEXT | Communication, computer skills, etc. |
| experienceRequired | STRING | Whether experience is required |
| **Work Conditions** | | |
| workingLocation | STRING | Where the job will be performed |
| workingHours | STRING | Full-time, part-time, shifts, flexible |
| employmentType | STRING | Permanent, contract, casual, commission |
| **Compensation** | | |
| remuneration | TEXT | Salary, wages, commission details |
| benefits | TEXT | Transport, meals, bonuses, training |
| targetCount | INTEGER | Number of positions available |
| **Management** | | |
| reportingStructure | STRING | Who the employee reports to |
| applicationProcedure | TEXT | How and where to apply |
| selectionProcess | TEXT | Interview, assessment, practical test |

### RoleApplication Model - Enhanced Fields

The RoleApplication table now captures comprehensive applicant information:

| Field | Type | Description |
|-------|------|-------------|
| **Basic Info** | | |
| id | INTEGER | Primary key |
| userId | INTEGER | Applicant's user ID |
| jobOpeningId | INTEGER | Job opening applied for |
| role | STRING | Role applied for |
| status | STRING | pending, approved, rejected |
| **Personal Information** | | |
| fullName | STRING | Official names |
| phoneNumber | STRING | Active contact number |
| emailAddress | STRING | Functional email |
| currentLocation | STRING | Current town or area |
| **Qualifications** | | |
| education | STRING | Highest academic qualification |
| experience | TEXT | Previous employment/experience |
| skills | TEXT | Relevant abilities |
| **Application Details** | | |
| motivation | TEXT | Why they want the opportunity (typed) |
| motivationLetterUrl | STRING | Uploaded motivation letter |
| cvUrl | STRING | CV document upload |
| supportingDocuments | JSON | Additional relevant documents |
| references | TEXT | JSON of referees |
| **Expectations** | | |
| availability | STRING | When they can start |
| expectedRemuneration | STRING | Salary/payment expectations |

## Implementation Status

### ✅ Completed
1. Database migrations for enhanced fields
2. Image upload for job openings
3. Document upload for applications (motivation letters, supporting docs)
4. Requirements expandable section on job cards
5. Clean two-section card layout (image + details)

### 🔄 Next Steps
1. Update JobOpening model to include all new fields
2. Update RoleApplication model to include all new fields
3. Update backend controllers to handle new fields
4. Create comprehensive admin form with all framework fields
5. Create detailed application form with all required fields
6. Create job detail view page showing all information
7. Add CV upload functionality
8. Add references collection (name, contact, relationship)
9. Add application review/management interface for admins

## Recommended Form Structure

### Admin Job Creation Form (Sections)

#### Section 1: Basic Information
- Job Title *
- Role Type (dropdown) *
- Cover Image * 
- Application Deadline *

#### Section 2: Job Description
- Job Description (What the person will be doing) *
- Key Responsibilities (dynamic list) *

#### Section 3: Requirements
- Qualifications (Academic/professional)
- Skills Required
- Experience Required (dropdown: Not required, 0-1 years, 1-3 years, 3+ years)

#### Section 4: Work Conditions
- Working Location *
- Working Hours (dropdown: Full-time, Part-time, Flexible, Shifts)
- Employment Type (dropdown: Permanent, Contract, Casual, Commission-based)

#### Section 5: Compensation
- Remuneration Structure *
- Benefits (dynamic list)
- Number of Positions *

#### Section 6: Management & Process
- Reporting Structure
- Application Procedure
- Selection Process

### Applicant Application Form (Sections)

#### Section 1: Personal Information
- Full Name * (pre-filled from user)
- Phone Number * (pre-filled from user)
- Email Address * (pre-filled from user)
- Current Location *

#### Section 2: Qualifications
- Highest Education Level *
- Previous Experience
- Relevant Skills *

#### Section 3: Documents
- CV Upload (PDF, DOC, DOCX)
- Motivation (Type or Upload) *
- Supporting Documents (optional)

#### Section 4: References
- Reference 1: Name, Phone, Relationship
- Reference 2: Name, Phone, Relationship (optional)

#### Section 5: Expectations
- When can you start? *
- Expected Remuneration *

## Payment Models by Role

| Role | Payment Structure |
|------|------------------|
| Delivery Agent | Per delivery + bonus OR salary |
| Marketer | Commission per referral/sale |
| Customer Care | Fixed salary or hourly |
| Sales Rep | Basic pay + commission |
| Social Media Manager | Monthly salary or contract |
| Photographer | Per assignment or project |
| Content Creator | Per deliverable or contract |
| Operations Assistant | Salary or hourly |

## Documents to Issue (Post-Selection)

After selecting a candidate, Comrades360 should provide:

1. Official offer letter
2. Employment contract or service agreement
3. Job description
4. Remuneration and commission schedule
5. Working hours and reporting arrangements
6. Company policies and code of conduct
7. Confidentiality and data protection agreement
8. Staff identification or authorization

## Recruitment Workflow

```
1. Job Advertisement
   ↓
2. Application Submission (via platform)
   ↓
3. Admin Reviews Applications
   ↓
4. Shortlisting (mark as "shortlisted")
   ↓
5. Interview & Assessment (schedule via platform)
   ↓
6. Selection (approve/reject)
   ↓
7. Offer Letter Generation (new feature needed)
   ↓
8. Onboarding & Contract Signing
```

## API Endpoints Needed

### Job Openings
- ✅ GET `/job-openings` - List all openings
- ✅ POST `/job-openings` - Create new opening
- ✅ PUT `/job-openings/:id` - Update opening
- ✅ DELETE `/job-openings/:id` - Delete opening
- 🔄 GET `/job-openings/:id/full` - Get detailed job info

### Applications
- ✅ POST `/role-applications` - Submit application
- ✅ GET `/role-applications` - List applications (admin)
- ✅ PUT `/role-applications/:id/status` - Update status
- 🔄 GET `/role-applications/:id/full` - Get full application details
- 🔄 POST `/role-applications/:id/schedule-interview` - Schedule interview
- 🔄 POST `/role-applications/:id/generate-offer` - Generate offer letter

### Documents
- ✅ POST `/upload/job-opening-image` - Upload job cover image
- ✅ POST `/upload/motivation-letter` - Upload motivation letter
- ✅ POST `/upload/supporting-document` - Upload supporting document
- 🔄 POST `/upload/cv` - Upload CV
- 🔄 POST `/upload/offer-letter` - Upload offer letter

## Notes

- All migrations are reversible
- Existing data is preserved
- New fields are nullable for backward compatibility
- Admin should gradually populate new fields for existing job openings
- Consider adding field validation rules in the model

## Future Enhancements

1. **Recruitment Dashboard Module**
   - Job analytics (applications per opening)
   - Candidate pipeline view
   - Interview scheduling calendar
   - Offer letter templates

2. **Applicant Tracking System**
   - Application status tracking
   - Email notifications at each stage
   - SMS reminders for interviews
   - Document verification workflow

3. **Employee Records**
   - Convert approved applicants to employees
   - Store contracts and agreements
   - Track performance and reviews
   - Manage payroll integration

4. **Compliance Features**
   - Employment Act compliance checks
   - Contractor vs employee classification
   - Document retention policies
   - Data protection compliance (GDPR/local laws)
