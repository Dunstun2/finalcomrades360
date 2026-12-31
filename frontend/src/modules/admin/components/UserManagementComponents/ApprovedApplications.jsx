import React, { useState, useEffect } from 'react';
import api, { adminApi } from '@/shared/services/api';
import { useAuth } from '@/contexts/AuthContext';

// ── shared helpers ──────────────────────────────────────────────────────────
const buildUrl = (p) => {
  if (!p) return null;
  if (p.startsWith('http://') || p.startsWith('https://')) return p;
  if (p.startsWith('/uploads/')) return p;
  if (p.startsWith('uploads/')) return `/${p}`;
  return `/uploads/${p}`;
};

const parseReferees = (data) => {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  try { return JSON.parse(data); } catch { return []; }
};

// ── ApplicationDetailModal (read-only view) ──────────────────────────────────
const ApplicationDetailModal = ({ application, onClose }) => {
  const [selectedImage, setSelectedImage] = useState(null);

  const referees = parseReferees(application.referees);
  const studentIdFrontUrl = buildUrl(application.studentIdFrontUrl || application.studentIdFront);
  const studentIdBackUrl = buildUrl(application.studentIdBackUrl || application.studentIdBack);
  const motivationLetterUrl = buildUrl(application.motivationLetterUrl);
  const cvUrl = buildUrl(application.cvUrl);
  const supportingDocs = Array.isArray(application.supportingDocuments) ? application.supportingDocuments : [];
  const hasStudentId = studentIdFrontUrl || studentIdBackUrl;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b">
          <h3 className="text-xl font-semibold text-gray-900">Application Details</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl">✕</button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
          {/* Left column */}
          <div className="space-y-4">
            {/* Applicant Info */}
            <div className="bg-gray-50 rounded-lg p-4 space-y-3">
              <h4 className="font-semibold text-gray-900">Applicant Information</h4>
              {[
                ['Name', application.fullName || application.user?.name || application.guestName || 'N/A'],
                ['Email', application.emailAddress || application.user?.email || application.guestEmail || 'N/A'],
                ['Phone', application.phoneNumber || application.user?.phone || application.guestPhone || 'N/A'],
                ['Location', application.currentLocation],
                ['Applied Role', application.appliedRole],
                ['Applied On', new Date(application.createdAt).toLocaleString()],
                ['Status', application.status],
              ].map(([label, val]) => val ? (
                <div key={label}>
                  <label className="block text-xs font-medium text-gray-500">{label}</label>
                  <div className="text-sm text-gray-900 bg-white p-2 border rounded capitalize">{val}</div>
                </div>
              ) : null)}
              {application.adminNotes && (
                <div>
                  <label className="block text-xs font-medium text-gray-500">Admin Notes</label>
                  <div className="text-sm text-gray-900 bg-white p-2 border rounded whitespace-pre-wrap">{application.adminNotes}</div>
                </div>
              )}
            </div>

            {/* Academic */}
            {(application.university || application.studentId) && (
              <div className="bg-blue-50 rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-gray-900">Academic Information</h4>
                {application.university && <div><label className="block text-xs font-medium text-gray-500">Institution</label><div className="text-sm bg-white p-2 border rounded">{application.university}</div></div>}
                {application.studentId && <div><label className="block text-xs font-medium text-gray-500">Student ID</label><div className="text-sm bg-white p-2 border rounded">{application.studentId}</div></div>}
              </div>
            )}

            {/* Referees */}
            {referees.length > 0 && (
              <div className="bg-green-50 rounded-lg p-4 space-y-2">
                <h4 className="font-semibold text-gray-900">Referees</h4>
                {referees.map((r, i) => (
                  <div key={i} className="bg-white p-3 border rounded text-sm">
                    <div className="font-medium">Referee {i + 1}</div>
                    <div><strong>Name:</strong> {r.name}</div>
                    <div><strong>Contact:</strong> {r.contact || r.phone || 'N/A'}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Student ID images */}
            {hasStudentId && (
              <div className="bg-gray-50 rounded-lg p-4">
                <h4 className="font-semibold text-gray-900 mb-3">Student ID Documents</h4>
                <div className="space-y-4">
                  {[['Front', studentIdFrontUrl], ['Back', studentIdBackUrl]].map(([side, url]) => url ? (
                    <div key={side} className="bg-white border rounded-lg p-3">
                      <div className="text-sm font-medium text-gray-700 mb-2">{side} Side</div>
                      <img
                        src={url}
                        alt={`Student ID ${side}`}
                        className="max-w-full max-h-56 object-contain cursor-pointer hover:opacity-90 transition-opacity"
                        onClick={() => setSelectedImage({ url, title: `Student ID – ${side}` })}
                        onError={(e) => { e.currentTarget.alt = 'Image failed to load'; e.currentTarget.style.border = '2px solid red'; }}
                      />
                      <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline mt-1 block">Open in new tab</a>
                    </div>
                  ) : null)}
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="space-y-4">
            {/* Motivation */}
            <div className="bg-yellow-50 rounded-lg p-4">
              <h4 className="font-semibold text-gray-900 mb-2">Motivation</h4>
              <div className="bg-white p-3 border rounded text-sm whitespace-pre-wrap">
                {application.reason || 'No typed motivation provided'}
              </div>
              {motivationLetterUrl && (
                <a href={motivationLetterUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 mt-3 px-3 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm font-medium hover:bg-purple-200">
                  📄 View Motivation Letter
                </a>
              )}
            </div>

            {/* Qualifications */}
            {(application.education || application.experience || application.skills) && (
              <div className="bg-purple-50 rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-gray-900">Qualifications & Experience</h4>
                {application.education && <div><label className="block text-xs font-medium text-gray-500">Education</label><div className="text-sm bg-white p-2 border rounded capitalize">{application.education.replace(/_/g, ' ')}</div></div>}
                {application.experience && <div><label className="block text-xs font-medium text-gray-500">Experience</label><div className="text-sm bg-white p-2 border rounded whitespace-pre-wrap">{application.experience}</div></div>}
                {application.skills && <div><label className="block text-xs font-medium text-gray-500">Skills</label><div className="text-sm bg-white p-2 border rounded whitespace-pre-wrap">{application.skills}</div></div>}
              </div>
            )}

            {/* Expectations */}
            {(application.availability || application.expectedRemuneration) && (
              <div className="bg-orange-50 rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-gray-900">Expectations</h4>
                {application.availability && <div><label className="block text-xs font-medium text-gray-500">Availability</label><div className="text-sm bg-white p-2 border rounded">{application.availability}</div></div>}
                {application.expectedRemuneration && <div><label className="block text-xs font-medium text-gray-500">Expected Remuneration</label><div className="text-sm bg-white p-2 border rounded">{application.expectedRemuneration}</div></div>}
              </div>
            )}

            {/* CV */}
            {cvUrl && (
              <div className="bg-green-50 rounded-lg p-4">
                <h4 className="font-semibold text-gray-900 mb-2">CV / Resume</h4>
                <a href={cvUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 bg-green-100 text-green-700 rounded-lg text-sm font-medium hover:bg-green-200">
                  📋 View CV
                </a>
              </div>
            )}

            {/* Supporting docs */}
            {supportingDocs.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-4">
                <h4 className="font-semibold text-gray-900 mb-2">Supporting Documents</h4>
                <div className="space-y-2">
                  {supportingDocs.map((doc, i) => (
                    <a key={i} href={buildUrl(doc.url)} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-2 px-3 py-2 bg-white border rounded-lg text-sm text-blue-600 hover:bg-blue-50">
                      📎 {doc.name || `Document ${i + 1}`}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t flex justify-end">
          <button onClick={onClose} className="px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700">Close</button>
        </div>
      </div>

      {/* Lightbox */}
      {selectedImage && (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-[10000]" onClick={() => setSelectedImage(null)}>
          <img src={selectedImage.url} alt={selectedImage.title} className="max-w-[90vw] max-h-[90vh] object-contain rounded shadow-2xl" />
        </div>
      )}
    </div>
  );
};

export default function ApprovedApplications() {
  console.log('Rendering ApprovedApplications component');

  const { user: currentUser } = useAuth();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus] = useState('approved');
  const [selectedApplications, setSelectedApplications] = useState([]);
  const [selectAll, setSelectAll] = useState(false);
  const [viewingApplication, setViewingApplication] = useState(null);

  // Log component mount and auth state
  useEffect(() => {
    console.log('Component mounted');
    console.log('Current user:', currentUser);
    return () => console.log('Component unmounted');
  }, []);

  // Log applications state changes
  useEffect(() => {
    console.log('Applications state updated:', {
      applications,
      loading,
      error,
      success,
      searchTerm,
      filterStatus,
      selectedApplications,
      selectAll
    });
  }, [applications, loading, error, success, searchTerm, filterStatus, selectedApplications, selectAll]);

  const resetAlerts = () => { setError(''); setSuccess(''); };

  const loadApplications = async () => {
    try {
      setLoading(true);
      resetAlerts();

      console.log('Fetching approved applications...');
      let response;

      try {
        console.log('Trying /api/role-applications endpoint...');
        response = await api.get('/role-applications', {
          params: { status: 'approved' }
        });
        console.log('Response from /api/role-applications:', response);
      } catch (error) {
        console.error('Error from /api/role-applications:', error);
        throw error;
      }

      const apps = response.data.data || response.data || [];
      console.log('Applications loaded:', apps);
      setApplications(Array.isArray(apps) ? apps : []);

      if (apps.length === 0) {
        console.log('No approved applications found');
        setError('No approved applications found.');
      } else {
        setSuccess(`Loaded ${apps.length} approved applications`);
      }
    } catch (e) {
      console.error('Error in loadApplications:', {
        message: e.message,
        response: e.response,
        stack: e.stack
      });
      setError(e.response?.data?.message || 'Failed to load applications. Please check console for details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  // Filter applications based on search term
  const filteredApplications = Array.isArray(applications)
    ? applications.filter(app => {
      if (!searchTerm) return true;
      const searchLower = searchTerm.toLowerCase();
      return (
        (app.user?.name?.toLowerCase().includes(searchLower)) ||
        ((app.emailAddress || app.user?.email || app.guestEmail || '')?.toLowerCase().includes(searchLower)) ||
        (app.appliedRole?.toLowerCase().includes(searchLower)) ||
        (app.status?.toLowerCase().includes(searchLower))
      );
    })
    : [];

  // Handle individual checkbox selection
  const handleSelectApplication = (applicationId) => {
    setSelectedApplications(prev => {
      if (prev.includes(applicationId)) {
        return prev.filter(id => id !== applicationId);
      } else {
        return [...prev, applicationId];
      }
    });
    setSelectAll(false);
  };

  // Handle select all checkbox
  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedApplications([]);
      setSelectAll(false);
    } else {
      setSelectedApplications(filteredApplications.map(app => app.id));
      setSelectAll(true);
    }
  };

  // Clear all selections
  const clearSelections = () => {
    setSelectedApplications([]);
    setSelectAll(false);
  };

  // Export selected applications
  const exportSelected = () => {
    if (selectedApplications.length === 0) {
      setError('Please select applications to export');
      return;
    }

    const selectedApps = filteredApplications.filter(app =>
      selectedApplications.includes(app.id)
    );

    const csvData = selectedApps.map(app => ({
      'Applicant Name': app.user?.name || 'N/A',
      'Email': (app.emailAddress || app.user?.email || app.guestEmail || 'N/A'),
      'Phone': (app.phoneNumber || app.user?.phone || app.guestPhone || 'N/A'),
      'Applied Role': app.appliedRole || 'N/A',
      'Status': app.status || 'N/A',
      'Applied Date': formatDate(app.createdAt),
      'Review Date': formatDate(app.reviewedAt)
    }));

    const csvContent = [
      Object.keys(csvData[0]).join(','),
      ...csvData.map(row => Object.values(row).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `approved-applications-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);

    setSuccess(`Exported ${selectedApplications.length} approved applications`);
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Test if component is rendering
  console.log('Rendering ApprovedApplications UI');

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Approved Role Applications</h3>
          <p className="text-sm text-gray-600">View all approved role requests</p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Search applications..."
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button
            onClick={loadApplications}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            🔄 Refresh
          </button>
          {selectedApplications.length > 0 && (
            <button
              onClick={exportSelected}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              📄 Export Selected ({selectedApplications.length})
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {error && <div className="p-3 rounded bg-red-100 text-red-700 border border-red-200">{error}</div>}
      {success && <div className="p-3 rounded bg-green-100 text-green-700 border border-green-200">{success}</div>}

      {/* Bulk Operations Bar */}
      {selectedApplications.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="text-sm font-medium text-blue-700">
                {selectedApplications.length} application(s) selected
              </span>
              <button
                onClick={clearSelections}
                className="text-sm text-blue-600 hover:text-blue-800 underline"
              >
                Clear Selection
              </button>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={exportSelected}
                className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-1"
              >
                <span>📄</span>
                Export Selected ({selectedApplications.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Applications Table */}
      {loading ? (
        <div className="bg-white rounded-lg shadow p-6 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading applications...</p>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-6 text-center">
          <p className="text-gray-500">
            {searchTerm
              ? 'No approved applications match your search.'
              : 'No approved applications found.'
            }
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200" style={{ minWidth: '800px' }}>
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    <input
                      type="checkbox"
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      checked={selectAll}
                      onChange={handleSelectAll}
                    />
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    User
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    Approved On
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredApplications.map((app) => (
                  <tr key={app.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <input
                        type="checkbox"
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                        checked={selectedApplications.includes(app.id)}
                        onChange={() => handleSelectApplication(app.id)}
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10 flex items-center justify-center rounded-full bg-blue-100 text-blue-600">
                          {app.user?.name?.charAt(0) || 'U'}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {app.fullName || app.user?.name || app.guestName || 'N/A'}
                          </div>
                          <div className="text-sm text-gray-500">
                            {(app.phoneNumber || app.user?.phone || app.guestPhone || 'N/A')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{(app.emailAddress || app.user?.email || app.guestEmail || 'N/A')}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                        {app.appliedRole || 'N/A'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(app.updatedAt || app.updated_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        onClick={() => setViewingApplication(app)}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs font-medium"
                      >
                        📄 View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewingApplication && (
        <ApplicationDetailModal
          application={viewingApplication}
          onClose={() => setViewingApplication(null)}
        />
      )}
    </div>
  );
}
