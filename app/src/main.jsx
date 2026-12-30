import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const apiRoot = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const statusNames = { confirmed: 'Approved', approved: 'Approved', pending: 'Pending', rejected: 'Rejected', cancelled: 'Cancelled', completed: 'Completed' };
const VALID_VIEWS = new Set(['resources', 'request', 'bookings', 'approvals', 'maintenance']);

function getAllowedViews(roleName) {
  const role = String(roleName || '').trim().toLowerCase();
  if (role === 'admin') return new Set(['resources', 'request', 'bookings', 'maintenance']);
  if (role === 'faculty') return new Set(['resources', 'request', 'bookings', 'approvals']);
  return new Set(['resources', 'request', 'bookings']);
}

function readViewFromHash() {
  const slug = window.location.hash.replace(/^#/, '').trim().toLowerCase();
  return VALID_VIEWS.has(slug) ? slug : '';
}

function writeViewHash(nextView, replace = false) {
  if (!VALID_VIEWS.has(nextView)) return;
  const target = `#${nextView}`;
  if (window.location.hash === target) return;
  if (replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.location.hash = target;
  }
}

function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return `${words[0]?.[0] || '?'}${words.length > 1 ? words.at(-1)[0] : ''}`.toUpperCase();
}

function dateTime(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function dateWindow(start, end) {
  if (!start || !end) return '—';
  const a = new Date(String(start).replace(' ', 'T'));
  const b = new Date(String(end).replace(' ', 'T'));
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${start} → ${end}`;
  const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const timeFmt = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
  if (a.getFullYear() !== b.getFullYear() || a.getMonth() !== b.getMonth() || a.getDate() !== b.getDate()) {
    return `${dateFmt.format(a)}, ${timeFmt.format(a)} – ${dateFmt.format(b)}, ${timeFmt.format(b)}`;
  }
  return `${dateFmt.format(a)} · ${timeFmt.format(a)}–${timeFmt.format(b)}`;
}

function toSqlDateTime(value) {
  return value ? (value.length === 16 ? `${value.replace('T', ' ')}:00` : value.replace('T', ' ')) : '';
}

function tomorrowAtTen() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setHours(10, 0, 0, 0);
  const part = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T10:00`;
}

function badgeClass(status) {
  const value = String(status || '').toLowerCase();
  if (value === 'pending') return 'warn';
  if (['confirmed', 'approved'].includes(value)) return 'ok';
  if (value === 'rejected') return 'bad';
  if (value === 'completed') return 'accent';
  return 'neutral';
}

function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  return <span className={`badge ${badgeClass(key)}`}><span aria-hidden="true">{key === 'pending' ? '◷' : ['confirmed', 'approved', 'completed'].includes(key) ? '✓' : key === 'rejected' ? '×' : '•'}</span>{statusNames[key] || key || 'Unknown'}</span>;
}

function RoleBadge({ role }) {
  const key = String(role || 'student').trim().toLowerCase();
  const label = key === 'admin' ? 'Admin' : key === 'faculty' ? 'Faculty' : 'Student';
  return <span className={`role-badge role-${key === 'admin' || key === 'faculty' ? key : 'student'}`}>{label}</span>;
}

function Icon({ name }) {
  const paths = {
    resources: <><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="6" height="7" rx="1"/><rect x="4" y="14" width="7" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
    request: <><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/></>,
    bookings: <><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6"/></>,
    approvals: <><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    maintenance: <><path d="M14 6a5 5 0 0 0 6 6l-9 9-4-4 9-9a5 5 0 0 1-6-6l3 3 3-1 1-3-3-3z"/></>,
    activity: <path d="M4 13h4l3-8 4 14 3-6h2"/>,
    search: <><circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    refresh: <><path d="M20 11a8 8 0 0 0-14-4L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4l2-2"/><path d="M20 20v-5h-5"/></>,
    check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
    x: <><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></>,
    box: <><path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/></>,
    shield: <><path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z"/><path d="m9 12 2 2 4-4"/></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></>,
    panel: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></>,
    lock: <><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></>
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('campusBookingToken') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('campusBookingUser') || 'null'); } catch { return null; }
  });
  const [authView, setAuthView] = useState('signin');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('student');
  const [view, setViewState] = useState(() => readViewFromHash() || 'resources');

  function setView(nextView) {
    if (!VALID_VIEWS.has(nextView)) return;
    setViewState(nextView);
    writeViewHash(nextView);
  }
  const [authMessage, setAuthMessage] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [resourceList, setResourceList] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [reports, setReports] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [status, setStatus] = useState('Connecting');
  const [resourceError, setResourceError] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [bookingSubmitNotice, setBookingSubmitNotice] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [availability, setAvailability] = useState('');
  const [selectedResource, setSelectedResource] = useState('');
  const [startTime, setStartTime] = useState(tomorrowAtTen);
  const [endTime, setEndTime] = useState(() => {
    const date = new Date(tomorrowAtTen());
    date.setHours(date.getHours() + 1);
    const part = (number) => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T${part(date.getHours())}:${part(date.getMinutes())}`;
  });
  const [purpose, setPurpose] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingsVersion, setBookingsVersion] = useState(0);
  const [filter, setFilter] = useState('pending');
  const [decisionBusy, setDecisionBusy] = useState(null);
  const [statusBusyId, setStatusBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [maintenanceError, setMaintenanceError] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const bookingSubmittingRef = useRef(false);
  const decisionInFlightRef = useRef(null);
  const isLoggedIn = Boolean(user);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    document.querySelectorAll('.app-content, .sidebar').forEach((el) => { el.scrollTop = 0; });
  }, [view, isLoggedIn, authView]);

  const roleName = String(user?.role_name || '').trim().toLowerCase();
  const isAdmin = roleName === 'admin';
  const isFaculty = roleName === 'faculty';
  const canReview = isAdmin || isFaculty;
  const autoApprove = user?.requires_approval === false || (user?.requires_approval === undefined && (isAdmin || isFaculty));

  function pushToast(type, text) {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((previous) => [...previous, { id, type, text }].slice(-4));
    setTimeout(() => setToasts((previous) => previous.filter((toast) => toast.id !== id)), 4500);
  }
  function dismissToast(id) { setToasts((previous) => previous.filter((toast) => toast.id !== id)); }
  const categories = useMemo(() => [...new Set(resourceList.map((resource) => resource.resource_type).filter(Boolean))].sort(), [resourceList]);
  const availableCount = resourceList.filter((resource) => String(resource.effective_status || resource.status || '').toLowerCase() === 'available').length;
  const underMaintenanceCount = resourceList.filter((resource) => String(resource.status || '').toLowerCase() === 'under_maintenance').length;
  const myBookings = bookings.filter((booking) => Number(booking.user_id) === Number(user?.user_id));
  const studentPendingBookings = bookings.filter((booking) =>
    String(booking.status || '').toLowerCase() === 'pending'
    && (String(booking.requester_role || '').toLowerCase() === 'student' || Number(booking.user_id) !== Number(user?.user_id))
  );
  const pendingCount = bookings.filter((booking) => String(booking.status).toLowerCase() === 'pending').length;
  const pendingStudentCount = studentPendingBookings.length;
  const approvedCount = bookings.filter((booking) => ['confirmed', 'approved'].includes(String(booking.status).toLowerCase())).length;
  const myActiveCount = myBookings.filter((booking) => ['pending', 'confirmed', 'approved'].includes(String(booking.status).toLowerCase())).length;

  async function request(path, { method = 'GET', body, auth = true } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetch(`${apiRoot}${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    } catch {
      throw Object.assign(new Error('Cannot reach server. Make sure the backend is running on port 3000.'), { network: true });
    }
    let data = {};
    try {
      const text = await response.text();
      if (text) data = JSON.parse(text);
    } catch {
      data = {};
    }
    if (response.status === 401 && auth) {
      await clearSession('Your session expired. Please sign in again.');
      throw Object.assign(new Error('Your session expired. Please sign in again.'), { status: 401 });
    }
    if (!response.ok) {
      const serverMessage = (typeof data?.error === 'string' && data.error.trim())
        || (typeof data?.message === 'string' && data.message.trim());
      throw Object.assign(new Error(serverMessage || `Request failed (${response.status}).`), {
        status: response.status,
        conflictType: data?.conflictType,
        conflictingBookingId: data?.conflictingBookingId
      });
    }
    return data;
  }

  async function clearSession(notice = '') {
    const oldToken = token;
    setToken('');
    setUser(null);
    setBookings([]);
    setResourceList([]);
    setReports([]);
    setResourceError('');
    setBookingError('');
    setBookingSubmitNotice(null);
    setMaintenanceError('');
    setSelectedResource('');
    setPurpose('');
    setSearch('');
    setCategory('');
    setAvailability('');
    setRejectTarget(null);
    setDecisionBusy(null);
    setStatusBusyId(null);
    bookingSubmittingRef.current = false;
    decisionInFlightRef.current = null;
    localStorage.removeItem('campusBookingToken');
    localStorage.removeItem('campusBookingUser');
    setViewState('resources');
    window.history.replaceState(null, '', window.location.pathname);
    if (notice) setAuthMessage({ type: 'warn', text: notice });
    if (oldToken) {
      try { await fetch(`${apiRoot}/logout`, { method: 'POST', headers: { Authorization: `Bearer ${oldToken}` } }); } catch { /* local session is already cleared */ }
    }
  }

  useEffect(() => {
    if (!token || !user) return;
    let cancelled = false;
    (async () => {
      setStatus('Connecting');
      setBookingsLoading(true);
      if (isAdmin) setMaintenanceLoading(true);
      try {
        const resources = await request('/resources', { auth: false });
        if (!cancelled) { setResourceList(Array.isArray(resources) ? resources : []); setResourceError(''); setStatus('Connected'); }
      } catch (error) {
        if (!cancelled) { setResourceError(error.message); setStatus('Offline'); }
      }
      try {
        const result = await request('/bookings');
        if (!cancelled) setBookings(Array.isArray(result) ? result : []);
      } catch (error) {
        if (!cancelled && error.status !== 401) setBookingError(error.message);
      } finally {
        if (!cancelled) setBookingsLoading(false);
      }
      if (isAdmin) {
        try {
          const result = await request('/maintenance-reports', { auth: false });
          if (!cancelled) { setReports(Array.isArray(result.reports) ? result.reports : []); setMaintenanceError(''); }
        } catch (error) {
          if (!cancelled) setMaintenanceError(error.message);
        } finally {
          if (!cancelled) setMaintenanceLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [token, user?.user_id, roleName]);

  useEffect(() => {
    if (user) {
      const hashView = readViewFromHash();
      const allowed = getAllowedViews(roleName);
      if (hashView && allowed.has(hashView)) {
        setViewState(hashView);
        writeViewHash(hashView, true);
      } else {
        const fallback = hashView ? 'resources' : (isAdmin ? 'bookings' : 'resources');
        setViewState(fallback);
        writeViewHash(fallback, true);
      }
    }
    setFilter('all');
  }, [user?.user_id, roleName]);

  useEffect(() => {
    function handleHashChange() {
      if (!user) return;
      const hashView = readViewFromHash();
      const allowed = getAllowedViews(roleName);
      if (hashView && allowed.has(hashView)) {
        setViewState(hashView);
      } else {
        setViewState('resources');
        writeViewHash('resources', true);
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [user?.user_id, roleName]);

  useEffect(() => {
    if (token && user && view === 'resources') {
      refreshResources(search.trim());
    }
  }, [view]);

  function logActivity(type, title, detail) {
    setLogs((previous) => [{ type, title, detail, time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }, ...previous].slice(0, 20));
  }

  async function handleSignIn(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim();
    try {
      const result = await request('/login', {
        method: 'POST',
        auth: false,
        body: { email, password: signInPassword, role: selectedRole }
      });
      localStorage.setItem('campusBookingToken', result.token);
      localStorage.setItem('campusBookingUser', JSON.stringify(result.user));
      setToken(result.token);
      setUser(result.user);
      setSignInPassword('');
      setAuthMessage(null);
    } catch (error) {
      setAuthMessage({ type: 'bad', text: error.message });
    } finally { setAuthBusy(false); }
  }

  async function handleSignUp(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    const form = new FormData(event.currentTarget);
    const payload = {
      first_name: String(form.get('first_name') || '').trim(),
      last_name: String(form.get('last_name') || '').trim(),
      email: String(form.get('email') || '').trim(),
      password: signUpPassword,
      role: selectedRole
    };
    try {
      await request('/auth/register', { method: 'POST', auth: false, body: payload });
      setSignInEmail(payload.email);
      setSignInPassword('');
      setSignUpPassword('');
      setAuthView('signin');
      setAuthMessage({ type: 'ok', text: 'User registered successfully. Please sign in.' });
    } catch (error) { setAuthMessage({ type: 'bad', text: error.message }); }
    finally { setAuthBusy(false); }
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (bookingSubmittingRef.current || bookingBusy) return;
    setBookingError('');
    setBookingSubmitNotice(null);
    const now = new Date();
    const currentMinDate = new Date(toLocalInput(now));
    const resource = resourceList.find((item) => Number(item.resource_id) === Number(selectedResource));
    if (!selectedResource || !startTime || !endTime || new Date(startTime) >= new Date(endTime)) {
      pushToast('bad', 'Please fix the highlighted fields.');
      return;
    }
    if (resource && !['available', 'active'].includes(String(resource.status || '').toLowerCase())) {
      pushToast('bad', 'This resource is currently unavailable for booking.');
      return;
    }
    if (new Date(startTime).getTime() < currentMinDate.getTime()) {
      pushToast('bad', 'Cannot book a time slot in the past. Please choose a current or future start time.');
      return;
    }
    if (new Date(endTime).getTime() <= now.getTime()) {
      pushToast('bad', 'End time must be in the future.');
      return;
    }
    bookingSubmittingRef.current = true;
    setBookingBusy(true);
    const start = toSqlDateTime(startTime);
    const end = toSqlDateTime(endTime);
    try {
      const result = await request('/bookings', { method: 'POST', body: { resource_id: Number(selectedResource), booking_date: start.slice(0, 10), start_time: start, end_time: end, purpose: purpose.trim() || null } });
      const wasAutoApproved = result.auto_approved === true || String(result.status || '').toLowerCase() === 'confirmed';
      pushToast('ok', wasAutoApproved ? `Booking #${result.booking_id} confirmed automatically for ${resource?.resource_name || 'the resource'}.` : `Request #${result.booking_id} submitted — pending approval.`);
      logActivity('ok', wasAutoApproved ? 'Booking auto-approved' : 'Booking request submitted', `#${result.booking_id} · ${resource?.resource_name || 'Campus resource'}`);
      setPurpose('');
      setBookingSubmitNotice(null);
      const [refreshedBookings] = await Promise.all([
        request('/bookings'),
        refreshResources(search.trim())
      ]);
      setBookings(Array.isArray(refreshedBookings) ? refreshedBookings : []);
      setBookingsVersion((v) => v + 1);
      setView('bookings');
    } catch (error) {
      if (error.status !== 401) {
        const isReviewerPendingConflict = (isAdmin || isFaculty) && error.conflictType === 'pending';
        setBookingSubmitNotice({
          type: isReviewerPendingConflict ? 'warn' : 'bad',
          message: error.message,
          conflictType: error.conflictType || null,
          conflictingBookingId: error.conflictingBookingId || null
        });
        if (!isReviewerPendingConflict) {
          pushToast('bad', error.status === 409 && error.conflictType !== 'concurrent_limit' ? `Time conflict: ${error.message}` : error.message);
        }
      }
    } finally {
      bookingSubmittingRef.current = false;
      setBookingBusy(false);
    }
  }

  async function cancelBooking(booking) {
    if (!booking?.booking_id || decisionInFlightRef.current === booking.booking_id) return;
    if (!window.confirm(`Cancel booking #${booking.booking_id}? This releases the reserved time slot.`)) return;
    decisionInFlightRef.current = booking.booking_id;
    setDecisionBusy(booking.booking_id);
    try {
      const result = await request(`/bookings/${booking.booking_id}`, { method: 'DELETE' });
      pushToast('ok', result.message || `Booking #${booking.booking_id} cancelled.`);
      logActivity('ok', 'Booking cancelled', `#${booking.booking_id}`);
      const [refreshedBookings] = await Promise.all([
        request('/bookings'),
        refreshResources(search.trim())
      ]);
      setBookings(Array.isArray(refreshedBookings) ? refreshedBookings : []);
      setBookingsVersion((v) => v + 1);
    } catch (error) {
      if (error.status !== 401) pushToast('bad', error.message);
    } finally {
      decisionInFlightRef.current = null;
      setDecisionBusy(null);
    }
  }

  async function changeResourceStatus(resource, nextStatus) {
    if (!resource?.resource_id || statusBusyId === resource.resource_id) return;
    setStatusBusyId(resource.resource_id);
    try {
      await request(`/resources/${resource.resource_id}/status`, { method: 'PATCH', body: { status: nextStatus } });
      pushToast('ok', `${resource.resource_name} set to ${nextStatus === 'under_maintenance' ? 'Maintenance' : nextStatus === 'retired' ? 'Retired' : 'Available'}.`);
      logActivity('ok', 'Resource status changed', `${resource.resource_name} → ${nextStatus}`);
      await refreshResources(search.trim());
    } catch (error) {
      if (error.status !== 401) pushToast('bad', error.message);
    } finally {
      setStatusBusyId(null);
    }
  }

  async function decideBooking(booking, decision, reason = '') {
    if (!booking?.booking_id || decisionInFlightRef.current === booking.booking_id) return false;
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    if (decision === 'rejected' && !trimmedReason) {
      pushToast('bad', 'Please provide a reason for rejection.');
      return false;
    }
    decisionInFlightRef.current = booking.booking_id;
    setDecisionBusy(booking.booking_id);
    try {
      await request(`/bookings/${booking.booking_id}/decision`, {
        method: 'PATCH',
        body: decision === 'rejected' ? { decision, reason: trimmedReason } : { decision }
      });
      pushToast('ok', decision === 'approved' ? `Booking #${booking.booking_id} approved.` : `Booking #${booking.booking_id} rejected.`);
      logActivity(
        decision === 'rejected' ? 'bad' : 'ok',
        `Booking ${decision}`,
        decision === 'rejected'
          ? `#${booking.booking_id} · ${booking.booked_by || booking.full_name || 'Campus user'} — ${trimmedReason}`
          : `#${booking.booking_id} · ${booking.booked_by || booking.full_name || 'Campus user'}`
      );
      const [refreshedBookings] = await Promise.all([
        request('/bookings'),
        refreshResources(search.trim())
      ]);
      setBookings(Array.isArray(refreshedBookings) ? refreshedBookings : []);
      setBookingsVersion((v) => v + 1);
      return true;
    } catch (error) {
      if (error.status !== 401) pushToast('bad', error.message);
      return false;
    } finally {
      decisionInFlightRef.current = null;
      setDecisionBusy(null);
    }
  }

  async function refreshBookings() {
    setBookingError('');
    setBookingsLoading(true);
    try { setBookings(await request('/bookings')); }
    catch (error) { if (error.status !== 401) setBookingError(error.message); }
    finally { setBookingsLoading(false); }
  }

  async function refreshResources(term = search) {
    setResourceError('');
    setStatus('Connecting');
    try {
      const resources = await request(term ? `/resources?search=${encodeURIComponent(term)}` : '/resources', { auth: false });
      setResourceList(Array.isArray(resources) ? resources : []);
      setStatus('Connected');
    } catch (error) { setResourceError(error.message); setStatus('Offline'); }
  }

  async function logout() {
    await clearSession();
    setAuthMessage(null);
    setLogs([]);
  }

  if (!token || !user) {
    return (
      <AuthScreen
        mode={authView}
        setMode={(next) => {
          setAuthView(next);
          setSignInPassword('');
          setSignUpPassword('');
          setAuthMessage(null);
        }}
        busy={authBusy}
        message={authMessage}
        signInEmail={signInEmail}
        setSignInEmail={setSignInEmail}
        signInPassword={signInPassword}
        setSignInPassword={setSignInPassword}
        signUpPassword={signUpPassword}
        setSignUpPassword={setSignUpPassword}
        selectedRole={selectedRole}
        setSelectedRole={(nextRole) => {
          setSelectedRole(nextRole);
          if (authView === 'signup' && nextRole !== selectedRole) {
            setAuthView('signin');
          }
          setSignInPassword('');
          setSignUpPassword('');
          setAuthMessage(null);
        }}
        onSignIn={handleSignIn}
        onSignUp={handleSignUp}
      />
    );
  }

  const visibleResources = resourceList.filter((resource) => {
    const byCategory = !category || resource.resource_type === category;
    const effective = String(resource.effective_status || resource.status || '').toLowerCase();
    const byAvailability = !availability || (availability === 'available' ? effective === 'available' : ['under_maintenance', 'maintenance'].includes(effective));
    return byCategory && byAvailability;
  });
  const applyFilter = (booking) => {
    const state = String(booking.status || '').toLowerCase();
    if (filter === 'pending') return state === 'pending';
    if (filter === 'approved') return ['confirmed', 'approved'].includes(state);
    if (filter === 'rejected') return state === 'rejected';
    if (filter === 'cancelled') return state === 'cancelled';
    if (filter === 'closed') return ['rejected', 'cancelled'].includes(state);
    return true;
  };
  const visibleBookings = (isAdmin ? bookings : myBookings).filter(applyFilter);

  const workspaceLabel = isAdmin ? 'ADMIN WORKSPACE' : isFaculty ? 'FACULTY WORKSPACE' : 'STUDENT WORKSPACE';
  const parsedMax = Number(user?.max_booking_hours);
  const maxHours = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : (ROLE_MAX_HOURS[roleName] ?? 2);
  const viewEyebrow = {
    resources: isAdmin ? 'Resource inventory' : 'Browse resources',
    request: 'Request booking',
    approvals: 'Student approvals',
    bookings: isAdmin ? 'All campus bookings' : 'My Bookings',
    maintenance: 'Maintenance'
  }[view] || view;
  const pageTitle = {
    resources: isAdmin ? 'Resource inventory' : 'Browse resources',
    request: 'Request a booking',
    approvals: 'Student approvals',
    bookings: isAdmin ? 'All campus bookings' : 'My Bookings',
    maintenance: 'Maintenance reports'
  }[view] || 'Smart Campus';
  const pageDesc = {
    resources: isAdmin ? 'Manage campus equipment status and live availability.' : 'Find a space, lab, or shared tool for your next class or project.',
    approvals: 'Review pending student booking requests and approve or reject them.',
    bookings: isAdmin ? 'Review, approve, override, or cancel bookings across all campus users.' : 'Review requests, upcoming reservations, and decision details.',
    maintenance: 'Review inspection and service records for campus equipment.'
  }[view] || '';

  const statusKpis = (list) => {
    const states = list.map((booking) => String(booking.status || '').toLowerCase());
    return [
      ['All requests', list.length],
      ['Pending', states.filter((state) => state === 'pending').length],
      ['Approved', states.filter((state) => ['confirmed', 'approved'].includes(state)).length],
      ['Rejected', states.filter((state) => state === 'rejected').length]
    ];
  };
  const studentRequests = bookings.filter((booking) => String(booking.requester_role || '').toLowerCase() === 'student' || Number(booking.user_id) !== Number(user?.user_id));
  const kpis = view === 'bookings'
    ? statusKpis(isAdmin ? bookings : myBookings)
    : view === 'approvals'
      ? statusKpis(studentRequests)
      : view === 'resources'
        ? [
            ['Resources', resourceList.length, 'Registered on campus'],
            ['Available', availableCount, 'Open for booking requests'],
            isAdmin
              ? ['Pending approvals', pendingCount, 'Waiting for review']
              : isFaculty
                ? ['Student approvals', pendingStudentCount, 'Pending student requests']
                : ['Under maintenance', underMaintenanceCount, 'Temporarily offline'],
            isAdmin
              ? ['Approved bookings', approvedCount, 'Across campus']
              : ['My active bookings', myActiveCount, 'Pending or approved']
          ]
        : [];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><div className="brand-mark" aria-hidden="true">SC</div><div><div className="brand-title">Smart Campus</div><div className="brand-sub">Resource &amp; lab booking</div></div></div>
          <div className="nav-right">
            <div className="identity"><span className="avatar">{initials(user.full_name)}</span><span className="identity-text"><span className="identity-name">{user.full_name}</span><RoleBadge role={roleName} /></span></div>
            <button type="button" className="btn-logout" onClick={logout}><Icon name="logout" />Log out</button>
          </div>
        </div>
      </header>

      <div className="shell">
        <Sidebar roleName={roleName} isAdmin={isAdmin} isFaculty={isFaculty} view={view} setView={setView} pendingCount={pendingCount} pendingStudentCount={pendingStudentCount} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((v) => !v)} maxHours={maxHours} autoApprove={autoApprove} activeCount={myActiveCount} />
        <main className="app-content">
          <div className="page-intro">
            <div className="page-eyebrow">{workspaceLabel} <span aria-hidden="true">/</span> {viewEyebrow}</div>
            <h1>{pageTitle}</h1>
            {pageDesc && <p>{pageDesc}</p>}
          </div>
          {kpis.length > 0 && <section className="kpi-grid" aria-label="Summary">
            {kpis.map(([label, value, caption]) => <Kpi key={label} label={label} value={value} caption={caption} />)}
          </section>}

          <div className="toast-region" aria-live="polite">{toasts.map((toast) => <div key={toast.id} className={`toast ${toast.type}`} role={toast.type === 'bad' ? 'alert' : 'status'}><p>{toast.text}</p><button type="button" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification">×</button></div>)}</div>
          {view === 'resources' && <ResourceInventory resources={visibleResources} categories={categories} search={search} setSearch={setSearch} onSearch={() => refreshResources(search.trim())} onReset={() => { setSearch(''); setCategory(''); setAvailability(''); refreshResources(''); }} category={category} setCategory={setCategory} availability={availability} setAvailability={setAvailability} error={resourceError} status={status} onRefresh={() => refreshResources('')} onPick={(id) => { setSelectedResource(String(id)); setBookingError(''); setBookingSubmitNotice(null); setView('request'); }} selectedId={selectedResource} isAdmin={isAdmin} onStatusChange={changeResourceStatus} statusBusyId={statusBusyId} loading={status === 'Connecting'} maxHours={maxHours} autoApprove={autoApprove} />}

          {view === 'request' && <BookingForm user={user} roleName={roleName} autoApprove={autoApprove} isReviewer={isAdmin || isFaculty} resources={resourceList} selectedResource={selectedResource} setSelectedResource={(value) => { setBookingSubmitNotice(null); setSelectedResource(value); }} startTime={startTime} setStartTime={(value) => { setBookingSubmitNotice(null); setStartTime(value); }} endTime={endTime} setEndTime={(value) => { setBookingSubmitNotice(null); setEndTime(value); }} purpose={purpose} setPurpose={setPurpose} busy={bookingBusy} onSubmit={submitBooking} request={request} version={bookingsVersion} submitNotice={bookingSubmitNotice} onCancel={() => { setBookingSubmitNotice(null); setView('resources'); }} onGoToApprovals={() => { setBookingSubmitNotice(null); if (isAdmin) { setFilter('pending'); setView('bookings'); } else if (isFaculty) { setView('approvals'); } }} />}

          {view === 'bookings' && <BookingsPanel mode={isAdmin ? 'admin' : 'mine'} isAdmin={isAdmin} canReview={isAdmin} currentUserId={user.user_id} bookings={visibleBookings} allBookings={isAdmin ? bookings : myBookings} loading={bookingsLoading} filter={filter} setFilter={setFilter} onRefresh={refreshBookings} onCancel={cancelBooking} onDecision={decideBooking} onRequestReject={setRejectTarget} decisionBusy={decisionBusy} error={bookingError} maxHours={maxHours} />}
          {view === 'approvals' && isFaculty && <BookingsPanel mode="faculty-approvals" isAdmin={false} canReview={true} currentUserId={user.user_id} bookings={studentPendingBookings} allBookings={studentPendingBookings} loading={bookingsLoading} filter="pending" setFilter={setFilter} onRefresh={refreshBookings} onCancel={cancelBooking} onDecision={decideBooking} onRequestReject={setRejectTarget} decisionBusy={decisionBusy} error={bookingError} maxHours={maxHours} />}
          <RejectBookingDialog
            booking={rejectTarget}
            busy={Boolean(rejectTarget && decisionBusy === rejectTarget.booking_id)}
            onClose={() => setRejectTarget(null)}
            onConfirm={async (reason) => {
              if (!rejectTarget) return;
              const ok = await decideBooking(rejectTarget, 'rejected', reason);
              if (ok) setRejectTarget(null);
            }}
          />
          {view === 'maintenance' && isAdmin && <MaintenancePanel reports={reports} loading={maintenanceLoading} error={maintenanceError} onRefresh={async () => {
            setMaintenanceLoading(true);
            setMaintenanceError('');
            try { const data = await request('/maintenance-reports', { auth: false }); setReports(Array.isArray(data.reports) ? data.reports : []); }
            catch (error) { setMaintenanceError(error.message); }
            finally { setMaintenanceLoading(false); }
          }} />}
        </main>
      </div>
    </>
  );
}

const LOGIN_ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'admin', label: 'Admin' }
];

const EMAIL_PLACEHOLDERS = {
  student: 'rollnumber@university.edu.in',
  faculty: 'facultyid@university.edu.in',
  admin: 'adminid@university.edu.in'
};

function AuthScreen({ mode, setMode, busy, message, signInEmail, setSignInEmail, signInPassword, setSignInPassword, signUpPassword, setSignUpPassword, selectedRole, setSelectedRole, onSignIn, onSignUp }) {
  const placeholder = EMAIL_PLACEHOLDERS[selectedRole] || EMAIL_PLACEHOLDERS.student;
  const banner = message && <div className={`alert ${message.type}`} role={message.type === 'bad' ? 'alert' : 'status'}>{message.text}</div>;
  return <>
    <header className="topbar"><div className="topbar-inner"><div className="brand"><div className="brand-mark">SC</div><div><div className="brand-title">Smart Campus</div><div className="brand-sub">Resource &amp; lab booking</div></div></div><span className="status-pill"><Icon name="shield" />University access</span></div></header>
    <main className="auth-page">
      <section className="auth-hero" aria-label="About Smart Campus">
        <span className="hero-tag"><Icon name="resources" />Campus resources, in one place</span>
        <h1>Make room for your next idea.</h1>
        <p className="hero-lead">Find and book the labs, study spaces, and shared equipment that help campus work move forward.</p>
        <div className="feature-grid">
          <div className="feature-card"><span className="feature-icon"><Icon name="search" /></span><strong>Find a fit</strong><span>Browse labs, rooms, and gear by availability.</span></div>
          <div className="feature-card"><span className="feature-icon"><Icon name="request" /></span><strong>Request a time</strong><span>Plan around classes and open hours.</span></div>
          <div className="feature-card"><span className="feature-icon"><Icon name="approvals" /></span><strong>Keep track</strong><span>Follow requests, approvals, and activity.</span></div>
        </div>
        <div className="glance-card">
          <h2>Booking at a glance</h2>
          <p>Clear limits and approvals for every campus role.</p>
          <ul>
            <li><span className="role-badge role-student">Student</span><span>Requests up to 2 hours; new requests enter Pending.</span></li>
            <li><span className="role-badge role-faculty">Faculty</span><span>Book up to 8 hours; free resources auto-approve. Review student requests with a required reason for rejection.</span></li>
            <li><span className="role-badge role-admin">Admin</span><span>Manage inventory, campus bookings, and maintenance.</span></li>
          </ul>
        </div>
      </section>
      <section className="auth-card" aria-labelledby="authTitle">
        <h2 id="authTitle">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="lead">{mode === 'signin' ? 'Sign in to find and book campus resources.' : 'Set up your account to request campus resources.'}</p>
        <div className="field-label">Choose your role</div>
        <div className="role-selector" role="group" aria-label={mode === 'signin' ? 'Sign in role' : 'Account role'}>
          {LOGIN_ROLES.map((option) => (
            <button key={option.value} type="button" className="role-option" aria-pressed={selectedRole === option.value} onClick={() => setSelectedRole(option.value)}>{option.label}</button>
          ))}
        </div>
        {mode === 'signin' ? <>
          <form key="signin-form" onSubmit={onSignIn}>
            <div className="field"><label htmlFor="loginEmail">University email</label><input id="loginEmail" name="email" type="email" autoComplete="email" placeholder={placeholder} value={signInEmail} onChange={(event) => setSignInEmail(event.target.value)} required /><p className="field-hint">Use the ID format assigned to your selected role.</p></div>
            <div className="field"><label htmlFor="loginPassword">Password</label><input id="loginPassword" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" value={signInPassword} onChange={(event) => setSignInPassword(event.target.value)} required /></div>
            {banner}
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in →'}</button>
          </form>
          <p className="auth-footer">New to Smart Campus? <button type="button" onClick={() => setMode('signup')}>Create an account</button></p>
        </> : <>
          <form key="signup-form" onSubmit={onSignUp}>
            <div className="name-row"><div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="first_name" autoComplete="given-name" maxLength="50" required /></div><div className="field"><label htmlFor="lastName">Last name</label><input id="lastName" name="last_name" autoComplete="family-name" maxLength="50" required /></div></div>
            <div className="field"><label htmlFor="signupEmail">University email</label><input id="signupEmail" name="email" type="email" autoComplete="email" placeholder={placeholder} required /></div>
            <div className="field"><label htmlFor="signupPassword">Password</label><input id="signupPassword" name="password" type="password" autoComplete="new-password" minLength="8" placeholder="Create a password" value={signUpPassword} onChange={(event) => setSignUpPassword(event.target.value)} required /><p className="field-hint">At least 8 characters.</p></div>
            {banner}
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          </form>
          <p className="auth-footer">Already have an account? <button type="button" onClick={() => setMode('signin')}>Sign in</button></p>
        </>}
        <p className="auth-secure"><Icon name="lock" />For authorized campus accounts</p>
      </section>
    </main>
  </>;
}

function Sidebar({ roleName, isAdmin, isFaculty, view, setView, pendingCount, pendingStudentCount, collapsed, onToggle, maxHours, autoApprove, activeCount }) {
  const links = isAdmin
    ? [
        { key: 'resources', label: 'Resource inventory', icon: 'resources' },
        { key: 'request', label: 'Request booking', icon: 'request' },
        { key: 'bookings', label: 'Approvals', icon: 'approvals', count: pendingCount },
        { key: 'maintenance', label: 'Maintenance', icon: 'maintenance' }
      ]
    : isFaculty
      ? [
          { key: 'resources', label: 'Browse resources', icon: 'resources' },
          { key: 'request', label: 'Request booking', icon: 'request' },
          { key: 'bookings', label: 'My Bookings', icon: 'bookings' },
          { key: 'approvals', label: 'Student Approvals', icon: 'approvals', count: pendingStudentCount }
        ]
      : [
          { key: 'resources', label: 'Browse resources', icon: 'resources' },
          { key: 'request', label: 'Request booking', icon: 'request' },
          { key: 'bookings', label: 'My Bookings', icon: 'bookings' }
        ];
  return <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Campus workspace navigation">
    <div className="sidebar-top">
      <span className="sidebar-heading">Workspace</span>
      <button type="button" className="sidebar-toggle" onClick={onToggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}><Icon name="panel" /></button>
    </div>
    <div className="sidebar-role"><RoleBadge role={roleName} /></div>
    <nav className="sidebar-nav" aria-label="Main navigation">
      {links.map((link) => <button key={link.key} type="button" className="sidebar-link" data-tip={link.label} title={collapsed ? link.label : undefined} aria-current={view === link.key ? 'page' : undefined} onClick={() => setView(link.key)}><span className="sidebar-icon"><Icon name={link.icon} /></span><span className="sidebar-label">{link.label}</span>{link.count > 0 && <span className="sidebar-count">{link.count}</span>}</button>)}
    </nav>
    <div className="limits-card" hidden={collapsed}>
      <div className="limits-title">Your Booking Limits</div>
      <dl>
        <div><dt>Max duration</dt><dd>{maxHours} hrs</dd></div>
        <div><dt>Approval</dt><dd>{autoApprove ? 'Auto' : 'Required'}</dd></div>
        <div><dt>Active bookings</dt><dd>{activeCount}</dd></div>
      </dl>
    </div>
    <p className="sidebar-note">Campus resources and bookings in one place.</p>
  </aside>;
}

function Kpi({ label, value, caption }) {
  return <div className="kpi-card"><div className="kpi-label">{label}</div><div className="kpi-val">{value}</div>{caption && <div className="kpi-sub">{caption}</div>}</div>;
}

const SPACE_CATEGORIES = new Set(['Labs', 'Rooms & Halls']);

function formatResourceLocation(resource) {
  return [
    resource.building_name,
    resource.floor_number != null ? (Number(resource.floor_number) === 0 ? 'Ground Floor' : `Floor ${resource.floor_number}`) : '',
    resource.room_number ? `Room ${resource.room_number}` : ''
  ].filter(Boolean).join(' · ') || '—';
}

function formatHHMM(value) {
  if (!value) return '';
  const str = String(value);
  const match = /(\d{2}):(\d{2})/.exec(str);
  return match ? `${match[1]}:${match[2]}` : str;
}

function ResourceInventory({ onStatusChange, statusBusyId, loading, resources, categories, search, setSearch, onSearch, onReset, category, setCategory, availability, setAvailability, error, status, onRefresh, onPick, selectedId, isAdmin, maxHours, autoApprove }) {
  const [openPopoverId, setOpenPopoverId] = useState(null);

  useEffect(() => {
    if (openPopoverId === null) return;
    function handleOutside(event) {
      if (!event.target.closest('.booked-today-wrap')) {
        setOpenPopoverId(null);
      }
    }
    function handleKey(event) {
      if (event.key === 'Escape') setOpenPopoverId(null);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openPopoverId]);

  return <div className="stack-lg" id="resourceInventoryPanel">
    <form className="filter-bar" onSubmit={(event) => { event.preventDefault(); onSearch(); }}>
      <div className="filter-search"><label className="sr-only" htmlFor="resourceSearch">Search resources</label><input id="resourceSearch" type="search" placeholder="Search resources or locations" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <div><label className="sr-only" htmlFor="resourceCategory">Category</label><select id="resourceCategory" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
      <div><label className="sr-only" htmlFor="resourceAvailability">Availability</label><select id="resourceAvailability" value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="">Any availability</option><option value="available">Available</option><option value="under_maintenance">Under maintenance</option></select></div>
      <span className="limit-badge">{maxHours} hour limit</span>
      <button type="submit" className="btn btn-primary btn-sm" id="searchBtn">Search</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>Reset</button>
    </form>

    <section className="list-section" aria-labelledby="resourcesTitle">
      <div className="list-head">
        <div><h2 id="resourcesTitle">{isAdmin ? 'Resource inventory' : <>Available resources <span className="resources-category-label">({category || 'All categories'})</span></>}</h2><p>{isAdmin ? 'Update the status of campus spaces and equipment.' : 'Browse campus spaces and shared equipment.'}</p></div>
        <div className="list-head-meta"><span className="result-count">Showing {resources.length}</span><button type="button" className="btn btn-ghost btn-sm" disabled={loading} onClick={onRefresh}>Refresh</button></div>
      </div>
      {error && <div className="alert bad" role="alert">{error}</div>}
      {resources.length ? <div className="card-list">
        {resources.map((resource) => {
          const effective = String(resource.effective_status || resource.status || 'available').toLowerCase();
          const isDisabled = ['under_maintenance', 'maintenance', 'retired'].includes(effective);
          const isSel = Number(selectedId) === Number(resource.resource_id);
          const isSpace = SPACE_CATEGORIES.has(resource.resource_type);
          const isPopOpen = openPopoverId === resource.resource_id;
          const todayCount = Number(resource.today_booking_count || 0);
          const todaySlots = Array.isArray(resource.today_bookings) ? resource.today_bookings : [];
          const spec = [resource.resource_type, isSpace && resource.capacity != null ? `${resource.capacity} seats` : '', resource.description].filter(Boolean).join(' · ');
          return <article key={resource.resource_id} className={`res-card ${isSel ? 'selected' : ''}`}>
            <div className="res-main">
              <div className="res-title"><h3>{resource.resource_name}</h3><span className="code-tag">{resource.resource_code}</span></div>
              <div className="res-sub"><p className="res-loc">{formatResourceLocation(resource)}</p>{spec && <p className="res-spec">{spec}</p>}</div>
            </div>
            <div className="res-side">
              <div className="res-time">
                {effective === 'in_use' && (resource.free_at_time || resource.free_at) && <span>Today · Free at {resource.free_at_time || formatHHMM(resource.free_at)}</span>}
                {todayCount > 0 && (
                  <span className="booked-today-wrap">
                    <button type="button" className="booked-today-pill" aria-expanded={isPopOpen} onClick={() => setOpenPopoverId(isPopOpen ? null : resource.resource_id)}>{todayCount} booked today</button>
                    {isPopOpen && (
                      <div className="booked-popover" role="dialog" aria-label={`Today's bookings for ${resource.resource_name}`}>
                        <div className="booked-popover-title">Approved today</div>
                        <ul className="booked-popover-list">
                          {todaySlots.map((slot, idx) => (
                            <li key={`${slot.start_time || ''}-${slot.end_time || ''}-${idx}`}>{slot.start_hhmm || formatHHMM(slot.start_time)}–{slot.end_hhmm || formatHHMM(slot.end_time)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </span>
                )}
              </div>
              <ResourceBadge resource={resource} />
              {isAdmin ? (
                <select className="status-select" aria-label={`Set status for ${resource.resource_name}`} disabled={statusBusyId === resource.resource_id} value={['under_maintenance', 'retired'].includes(resource.status) ? resource.status : 'available'} onChange={(event) => onStatusChange(resource, event.target.value)}>
                  <option value="available">Available</option><option value="under_maintenance">Maintenance</option><option value="retired">Retired</option>
                </select>
              ) : (
                <button className={`btn btn-sm ${effective === 'in_use' ? 'btn-soft' : 'btn-primary'}`} type="button" disabled={isDisabled} onClick={() => onPick(resource.resource_id)}>
                  {isDisabled ? 'Unavailable' : effective === 'in_use' ? 'View schedule' : 'Request booking'}
                </button>
              )}
            </div>
          </article>;
        })}
      </div> : <div className="empty-card">{status === 'Offline' ? 'Resource inventory is unavailable. Check the server and retry.' : loading ? <span className="loading-line"><span className="spinner" aria-hidden="true" /> Loading campus resources…</span> : 'No resources match these filters.'}</div>}
      {!isAdmin && <p className="footnote"><Icon name="clock" />{autoApprove ? `Bookings are limited to ${maxHours} hours and are auto-approved when there is no conflict.` : `Student requests are limited to ${maxHours} hours and enter Pending until reviewed.`}</p>}
    </section>
  </div>;
}

function ResourceBadge({ resource, status }) {
  const key = String(resource ? (resource.effective_status || resource.status) : status || '').toLowerCase();
  if (key === 'available' || key === 'active') return <span className="badge ok">Available</span>;
  if (key === 'in_use') return <span className="badge warn">In use</span>;
  if (key === 'under_maintenance' || key === 'maintenance') return <span className="badge neutral">Maintenance</span>;
  if (key === 'retired') return <span className="badge neutral">Retired</span>;
  return <span className="badge neutral">{key.replaceAll('_', ' ') || 'Unknown'}</span>;
}

function toLocalInput(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function nextUpcomingSlot(reference = new Date()) {
  const next = new Date(reference);
  next.setSeconds(0, 0);
  const remainder = next.getMinutes() % 15;
  next.setMinutes(next.getMinutes() + (15 - remainder));
  return next;
}

function clockTime(value) {
  const match = /(\d{2}):(\d{2})/.exec(String(value || ''));
  if (!match) return String(value || '');
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]));
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

const ROLE_MAX_HOURS = { student: 2, faculty: 8, admin: 24 };

function BookingForm({ user, roleName, autoApprove, isReviewer, resources, selectedResource, setSelectedResource, startTime, setStartTime, endTime, setEndTime, purpose, setPurpose, busy, onSubmit, request, version, submitNotice, onGoToApprovals, onCancel }) {
  const [submitted, setSubmitted] = useState(false);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const isBookable = (resource) => ['available', 'active'].includes(String(resource.status || '').toLowerCase());
  const resource = resources.find((item) => String(item.resource_id) === String(selectedResource));
  const date = startTime ? startTime.slice(0, 10) : '';
  const isSpace = resource && SPACE_CATEGORIES.has(resource.resource_type);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedResource || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { setSlots([]); setSlotsError(''); return undefined; }
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsError('');
    request(`/resources/${selectedResource}/bookings?date=${date}`, { auth: false })
      .then((rows) => { if (!cancelled) setSlots(Array.isArray(rows) ? rows : []); })
      .catch((error) => { if (!cancelled) { setSlots([]); setSlotsError(error.message); } })
      .finally(() => { if (!cancelled) setSlotsLoading(false); });
    return () => { cancelled = true; };
  }, [selectedResource, date, version]);

  const nowDate = new Date(nowTick);
  const currentMin = toLocalInput(nowDate);
  const currentMinDate = new Date(currentMin);
  const endMin = startTime && startTime > currentMin ? startTime : currentMin;
  const startInPast = Boolean(startTime) && new Date(startTime).getTime() < currentMinDate.getTime();
  const endInPast = Boolean(endTime) && new Date(endTime).getTime() <= nowDate.getTime();
  const parsedUserMaxHours = Number(user?.max_booking_hours);
  const maxBookingHours = Number.isFinite(parsedUserMaxHours) && parsedUserMaxHours > 0
    ? parsedUserMaxHours
    : (ROLE_MAX_HOURS[roleName] ?? 2);
  const startMs = startTime ? new Date(startTime).getTime() : NaN;
  const endMs = endTime ? new Date(endTime).getTime() : NaN;
  const durationHours = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
    ? (endMs - startMs) / (1000 * 60 * 60)
    : 0;
  const exceedsMaxHours = durationHours > maxBookingHours;

  const resourceUnavailable = Boolean(resource && !isBookable(resource));
  const errors = {};
  if (!selectedResource) errors.resource = 'Select a resource to book.';
  else if (resourceUnavailable) errors.resource = 'This resource is currently unavailable for booking.';
  if (!startTime) errors.start = 'Choose a start time.';
  else if (startInPast) errors.start = 'Cannot book a time slot in the past. Please choose a current or future start time.';
  if (!endTime) errors.end = 'Choose an end time.';
  else if (startTime && new Date(endTime) <= new Date(startTime)) errors.end = 'End time must be after Start time.';
  else if (endInPast) errors.end = 'End time must be in the future.';
  if (exceedsMaxHours) errors.duration = `Exceeds your role's maximum booking duration of ${maxBookingHours} hours.`;
  const showResourceError = (submitted || resourceUnavailable) && errors.resource;
  const showStartError = (submitted || startInPast) && errors.start;
  const showEndError = errors.end && (submitted || startTime || endInPast);
  const overlaps = startTime && endTime && !errors.end && slots.some((slot) => new Date(String(slot.start_time).replace(' ', 'T')) < new Date(endTime) && new Date(String(slot.end_time).replace(' ', 'T')) > new Date(startTime));

  function extend(hours) {
    const now = new Date();
    const minStr = toLocalInput(now);
    const parsedStart = startTime ? new Date(startTime) : null;
    const isInvalidOrPast = !parsedStart || Number.isNaN(parsedStart.getTime()) || parsedStart.getTime() < new Date(minStr).getTime();
    const baseStart = isInvalidOrPast ? nextUpcomingSlot(now) : parsedStart;
    if (isInvalidOrPast) {
      setStartTime(toLocalInput(baseStart));
    }
    const end = new Date(baseStart);
    end.setHours(end.getHours() + hours);
    setEndTime(toLocalInput(end));
  }
  function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    onSubmit(event);
  }

  const durationLabel = durationHours > 0 ? `${Number.isInteger(durationHours) ? durationHours : durationHours.toFixed(1)} ${durationHours === 1 ? 'hour' : 'hours'}` : '—';
  const selectedDay = date ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(`${date}T00:00`)) : 'selected date';

  return <div className="stack-lg">
    <div className="intro-banner"><h2>Book a campus resource</h2><p>Choose a resource and time. {autoApprove ? `Your bookings can be up to ${maxBookingHours} hours and are auto-approved when there is no conflict.` : `Requests can be up to ${maxBookingHours} hours and require approval.`}</p></div>
    <div className="booking-layout">
      <section className="card booking-card" id="bookingRequestPanel" aria-labelledby="bookingFormTitle">
        <h2 id="bookingFormTitle" className="section-title">Booking details</h2>
        <form onSubmit={handleSubmit} noValidate>
          <div className="field"><label htmlFor="resourceId">Resource <span className="req">*</span></label>
            <select id="resourceId" value={selectedResource} aria-invalid={Boolean(showResourceError)} onChange={(event) => setSelectedResource(event.target.value)}>
              <option value="">Select a resource…</option>
              {resources.map((item) => <option key={item.resource_id} value={item.resource_id} disabled={!isBookable(item)}>{item.resource_name} · {item.resource_code}{isBookable(item) ? '' : ` (${String(item.status).replaceAll('_', ' ')})`}</option>)}
            </select>
            {showResourceError && <p className="field-error">{errors.resource}</p>}
          </div>
          <div className="grid-2">
            <div className="field"><label htmlFor="startTime">Start <span className="req">*</span></label><input id="startTime" type="datetime-local" min={currentMin} value={startTime} aria-invalid={Boolean(showStartError)} onChange={(event) => setStartTime(event.target.value)} />{showStartError && <p className="field-error" role="alert">{errors.start}</p>}</div>
            <div className="field"><label htmlFor="endTime">End <span className="req">*</span></label><input id="endTime" type="datetime-local" min={endMin} value={endTime} aria-invalid={Boolean(showEndError || exceedsMaxHours)} onChange={(event) => setEndTime(event.target.value)} />{showEndError && <p className="field-error" role="alert">{errors.end}</p>}</div>
          </div>
          {exceedsMaxHours && <p className="field-error" role="alert" style={{ margin: '-6px 0 12px' }}>{errors.duration}</p>}
          <div className="chip-row"><span>Duration</span>{[1, 2, 3].map((hours) => <button key={hours} type="button" className="chip" onClick={() => extend(hours)}>+{hours} hr{hours > 1 ? 's' : ''}</button>)}</div>
          {overlaps && <p className="field-warn">This window overlaps an approved booking shown on the right.</p>}
          <div className="field"><label htmlFor="purpose">Purpose of booking <span className="opt">(optional)</span></label><textarea id="purpose" rows="4" maxLength="255" value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="e.g. Course project, lab session" /><div className="char-count">{purpose.length} / 255</div></div>
          <p className={`role-hint ${autoApprove ? 'auto' : ''}`}>{autoApprove ? 'Your booking will be auto-approved if there is no conflict' : 'Requests enter Pending after submission.'}</p>
          {submitNotice && (
            <div className={`alert ${submitNotice.type === 'warn' ? 'warn' : 'bad'} conflict-banner`} role={submitNotice.type === 'warn' ? 'status' : 'alert'}>
              <p>{submitNotice.message}</p>
              {submitNotice.type === 'warn' && isReviewer && (
                <div className="conflict-actions"><button type="button" className="btn btn-sm btn-warn-outline" onClick={onGoToApprovals}>Review in Approvals →</button></div>
              )}
            </div>
          )}
          <div className="form-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || startInPast || endInPast || exceedsMaxHours || resourceUnavailable}>{busy ? 'Submitting…' : 'Submit request'}</button>
            <button className="btn btn-plain" type="button" onClick={onCancel}>Cancel</button>
          </div>
        </form>
      </section>

      <div className="booking-side">
        <aside className="card" aria-label="Request summary">
          <h2 className="section-title">Request summary</h2>
          {!resource ? <div className="empty-state"><strong>No resource selected</strong><span>Pick a resource to see its details and booked slots.</span></div> : <>
            <div className="sum-resource"><strong>{resource.resource_name}</strong><span>{formatResourceLocation(resource)}</span></div>
            <div className="sum-when">{startTime && endTime ? dateWindow(startTime, endTime) : '—'}</div>
            <dl className="sum-rows">
              <div><dt>Duration</dt><dd>{durationLabel}</dd></div>
              <div><dt>Status preview</dt><dd><span className={`badge ${autoApprove ? 'ok' : 'warn'}`}>{autoApprove ? 'Auto-approved' : 'Pending'}</span></dd></div>
            </dl>
            <p className="sum-note">{autoApprove ? 'Confirmed automatically when there is no conflict.' : 'A faculty member will review your request.'}</p>
            <h3 className="sub-title">Booked slots on {selectedDay}</h3>
            {slotsLoading ? <p className="loading-line"><span className="spinner" aria-hidden="true" /> Loading slots…</p>
              : slotsError ? <p className="field-error">{slotsError}</p>
              : slots.length ? <ul className="slot-list">{slots.map((slot, index) => <li key={`${slot.start_time || ''}-${slot.end_time || ''}-${index}`}><span>{clockTime(slot.start_time)} – {clockTime(slot.end_time)}</span><span className="badge ok">Approved</span></li>)}</ul>
              : <div className="empty-state compact"><span>No approved bookings on this date</span></div>}
          </>}
        </aside>
        <aside className="card" aria-label="Booking guidelines">
          <h2 className="section-title">Booking guidelines</h2>
          <ul className="guidelines">
            <li>Maximum {maxBookingHours} hours per request.</li>
            <li>Request only for course or research use.</li>
            <li>Cancel pending requests before the start time.</li>
          </ul>
        </aside>
      </div>
    </div>
  </div>;
}

function slotParts(start, end) {
  const a = new Date(String(start || '').replace(' ', 'T'));
  const b = new Date(String(end || '').replace(' ', 'T'));
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return { day: dateWindow(start, end), time: '' };
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(a);
  const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { day, time: `${hm(a)}–${hm(b)}` };
}

const roleLabels = { student: 'Student', faculty: 'Faculty', admin: 'Admin' };
const isApprovedState = (s) => ['confirmed', 'approved'].includes(s);
const isSelfApproved = (booking) => {
  const approverId = booking.approved_by ?? booking.approver_id ?? booking.decided_by;
  if (approverId != null && booking.user_id != null) {
    return String(approverId) === String(booking.user_id);
  }
  const approverEmail = (booking.approver_email || booking.decided_by_email || '').trim().toLowerCase();
  const requesterEmail = (booking.requester_email || booking.user_email || '').trim().toLowerCase();
  if (approverEmail && requesterEmail) {
    return approverEmail === requesterEmail;
  }
  const deciderName = (booking.decided_by_name || booking.approved_by_name || booking.approver_name || '').trim().toLowerCase();
  const requesterName = (booking.booked_by || booking.full_name || '').trim().toLowerCase();
  const deciderRole = (booking.decided_by_role || '').trim().toLowerCase();
  const requesterRole = (booking.requester_role || '').trim().toLowerCase();
  return Boolean(deciderName && requesterName && deciderName === requesterName && (!deciderRole || !requesterRole || deciderRole === requesterRole));
};

function MyBookingsList({ bookings, loading, emptyText, onCancel, decisionBusy }) {
  if (loading) return <div className="empty-card"><span className="loading-line"><span className="spinner" aria-hidden="true" /> Loading bookings…</span></div>;
  if (!bookings.length) return <div className="empty-card">{emptyText}</div>;
  return <div className="mb-table" role="table" aria-label="My bookings">
    <div className="mb-row mb-header" role="row">{['Resource', 'Time slot', 'Status', 'Remarks', 'Action'].map((label) => <div key={label} role="columnheader">{label}</div>)}</div>
    {bookings.map((booking) => {
      const state = String(booking.status).toLowerCase();
      const slot = slotParts(booking.start_time, booking.end_time);
      const upcoming = new Date(String(booking.end_time || '').replace(' ', 'T')).getTime() > Date.now();
      const cancellable = state === 'pending' || (['confirmed', 'approved'].includes(state) && upcoming);
      const busy = decisionBusy === booking.booking_id;
      const approver = booking.decided_by_name || booking.approved_by_name || booking.approver_name;
      const approverLabel = approver && booking.decided_by_role ? `${approver} (${roleLabels[booking.decided_by_role] || booking.decided_by_role})` : approver;
      const remark = state === 'rejected'
        ? <span className="mb-remark rejected">{booking.rejection_reason || 'No reason provided'}</span>
        : <span className="mb-remark">{state === 'pending' ? 'Awaiting review' : isApprovedState(state) ? (isSelfApproved(booking) ? 'Auto-approved' : (approverLabel ? `Approved by ${approverLabel}` : 'Confirmed')) : state === 'cancelled' ? (booking.cancelled_by_role === 'admin' ? 'Cancelled by Admin' : 'Cancelled by user') : '—'}</span>;
      return <div key={booking.booking_id} className="mb-row" role="row">
        <div role="cell"><div className="mb-main">{booking.resource_name || 'Resource unavailable'}</div><div className="mb-sub">#{booking.booking_id}{booking.resource_code ? ` · ${booking.resource_code}` : ''}</div></div>
        <div role="cell"><div className="mb-main mb-date">{slot.day}</div>{slot.time && <div className="mb-sub">{slot.time}</div>}</div>
        <div role="cell"><StatusBadge status={booking.status} /></div>
        <div role="cell">{remark}</div>
        <div role="cell" className="mb-action">{cancellable ? <button type="button" className="btn btn-danger-outline btn-sm" disabled={busy} onClick={() => onCancel(booking)}>{busy ? 'Cancelling…' : 'Cancel'}</button> : <span className="mb-sub">—</span>}</div>
      </div>;
    })}
  </div>;
}

function AdminBookingsTable({ bookings, loading, emptyText, onCancel, onDecision, onRequestReject, decisionBusy }) {
  if (loading) return <div className="empty-card"><span className="loading-line"><span className="spinner" aria-hidden="true" /> Loading bookings…</span></div>;
  if (!bookings.length) return <div className="empty-card">{emptyText}</div>;
  return <div className="mb-table ab-table" role="table" aria-label="All campus bookings">
    <div className="mb-row mb-header" role="row">{['Resource', 'Time slot', 'Requested by', 'Status', 'Decision & remarks', 'Action'].map((label) => <div key={label} role="columnheader">{label}</div>)}</div>
    {bookings.map((booking) => {
      const state = String(booking.status || '').toLowerCase();
      const slot = slotParts(booking.start_time, booking.end_time);
      const busy = decisionBusy === booking.booking_id;
      const role = String(booking.requester_role || 'student').toLowerCase();
      const decider = booking.decided_by_name ? `${booking.decided_by_name}${booking.decided_by_role ? ` (${roleLabels[booking.decided_by_role] || booking.decided_by_role})` : ''}` : '';
      const purpose = booking.purpose ? <div className="mb-sub ab-purpose" title={booking.purpose}>{booking.purpose}</div> : null;
      let decision;
      if (state === 'pending') decision = <><span className="mb-remark">Awaiting review</span>{purpose}</>;
      else if (isApprovedState(state)) decision = <><span className="mb-remark">{isSelfApproved(booking) ? 'Auto-approved' : (decider ? `Approved by ${decider}` : (role === 'student' ? 'Approved' : 'Auto-approved'))}</span>{purpose}</>;
      else if (state === 'rejected') decision = <><span className="mb-remark">{decider ? `Rejected by ${decider}` : 'Rejected'}</span><div className="mb-remark rejected">{booking.rejection_reason || 'No reason provided'}</div></>;
      else if (state === 'cancelled') decision = <span className="mb-remark">{booking.cancelled_by_role === 'admin' ? 'Cancelled by Admin' : 'Cancelled by user'}</span>;
      else decision = <span className="mb-remark">—</span>;
      let actions = <span className="mb-sub">—</span>;
      if (state === 'pending') actions = <div className="ab-actions">
        <button type="button" className="btn btn-approve btn-sm" disabled={busy} onClick={() => onDecision(booking, 'approved')}>Approve</button>
        <button type="button" className="btn btn-danger-outline btn-sm" disabled={busy} onClick={() => onRequestReject(booking)}>Reject</button>
      </div>;
      else if (isApprovedState(state)) actions = <button type="button" className="btn btn-danger-outline btn-sm" disabled={busy} onClick={() => onCancel(booking)}>{busy ? 'Cancelling…' : 'Cancel'}</button>;
      return <div key={booking.booking_id} className="mb-row" role="row">
        <div role="cell"><div className="mb-main">{booking.resource_name || 'Resource unavailable'}</div><div className="mb-sub">#{booking.booking_id}{booking.resource_code ? ` · ${booking.resource_code}` : ''}</div></div>
        <div role="cell"><div className="mb-main mb-date">{slot.day}</div>{slot.time && <div className="mb-sub">{slot.time}</div>}</div>
        <div role="cell"><div className="mb-main">{booking.booked_by || booking.full_name || 'Unknown user'} <span className={`role-pill role-pill-${roleLabels[role] ? role : 'student'}`}>{roleLabels[role] || 'Student'}</span></div>{booking.user_email && <div className="mb-sub ab-email">{booking.user_email}</div>}</div>
        <div role="cell"><StatusBadge status={booking.status} /></div>
        <div role="cell">{decision}</div>
        <div role="cell" className="mb-action">{actions}</div>
      </div>;
    })}
  </div>;
}

function StudentApprovalsTable({ bookings, loading, emptyText, canReview, onDecision, onRequestReject, decisionBusy }) {
  if (loading) return <div className="empty-card"><span className="loading-line"><span className="spinner" aria-hidden="true" /> Loading bookings…</span></div>;
  if (!bookings.length) return <div className="empty-card">{emptyText}</div>;
  return <div className="mb-table sa-table" role="table" aria-label="Student approvals">
    <div className="mb-row mb-header" role="row">{['Resource', 'Time slot requested', 'Requested by', 'Purpose', 'Status', 'Action'].map((label) => <div key={label} role="columnheader">{label}</div>)}</div>
    {bookings.map((booking) => {
      const state = String(booking.status || '').toLowerCase();
      const pending = state === 'pending';
      const slot = slotParts(booking.start_time, booking.end_time);
      const busy = decisionBusy === booking.booking_id;
      const purposeText = booking.purpose ? String(booking.purpose).trim() : '';
      let actionContent;
      if (canReview && pending) {
        actionContent = <div className="ab-actions">
          <button type="button" className="btn btn-approve btn-sm" disabled={busy} onClick={() => onDecision(booking, 'approved')}>Approve</button>
          <button type="button" className="btn btn-danger-outline btn-sm" disabled={busy} onClick={() => onRequestReject(booking)}>Reject</button>
        </div>;
      } else if (state === 'rejected') {
        actionContent = <span className="mb-remark rejected sa-decision" title={booking.rejection_reason || undefined}>{booking.rejection_reason || 'Rejected'}</span>;
      } else if (isApprovedState(state)) {
        const approver = booking.decided_by_name || booking.approved_by_name || booking.approver_name;
        actionContent = <span className="mb-remark sa-decision">{isSelfApproved(booking) ? 'Auto-approved' : (approver ? `Approved by ${approver}` : 'Approved')}</span>;
      } else {
        actionContent = <span className="mb-sub">—</span>;
      }
      return <div key={booking.booking_id} className="mb-row" role="row">
        <div role="cell"><div className="mb-main">{booking.resource_name || 'Resource unavailable'}</div><div className="mb-sub">#{booking.booking_id}{booking.resource_code ? ` · ${booking.resource_code}` : ''}</div></div>
        <div role="cell"><div className="mb-main mb-date">{slot.day}</div>{slot.time && <div className="mb-sub">{slot.time}</div>}</div>
        <div role="cell"><div className="mb-main">{booking.booked_by || booking.full_name || 'Unknown user'}</div>{booking.user_email && <div className="mb-sub ab-email">{booking.user_email}</div>}</div>
        <div role="cell"><div className={`sa-purpose ${purposeText ? '' : 'mb-sub'}`} title={purposeText || undefined}>{purposeText || '—'}</div></div>
        <div role="cell"><StatusBadge status={booking.status} /></div>
        <div role="cell" className="mb-action">{actionContent}</div>
      </div>;
    })}
  </div>;
}

function BookingsPanel({ mode = 'mine', isAdmin, canReview, currentUserId, bookings, allBookings, loading, filter, setFilter, onRefresh, onCancel, onDecision, onRequestReject, decisionBusy, error, maxHours }) {
  const [roleTab, setRoleTab] = useState('all');
  const isFacultyApprovals = mode === 'faculty-approvals';
  const showReviewerCols = mode === 'admin' || isFacultyApprovals;
  const showTabs = !isFacultyApprovals;
  const stateOf = (booking) => String(booking.status).toLowerCase();
  const counts = {
    all: allBookings.length,
    pending: allBookings.filter((booking) => stateOf(booking) === 'pending').length,
    approved: allBookings.filter((booking) => ['confirmed', 'approved'].includes(stateOf(booking))).length,
    rejected: allBookings.filter((booking) => stateOf(booking) === 'rejected').length,
    cancelled: allBookings.filter((booking) => stateOf(booking) === 'cancelled').length,
    closed: allBookings.filter((booking) => ['rejected', 'cancelled'].includes(stateOf(booking))).length
  };
  const tabs = mode === 'admin'
    ? [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['closed', 'Rejected / Cancelled']]
    : [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];
  const roleOf = (booking) => String(booking.requester_role || 'student').toLowerCase();
  const roleTabs = [['all', 'All'], ['student', 'Students'], ['faculty', 'Faculty'], ['admin', 'Admins']];
  const roleCounts = Object.fromEntries(roleTabs.map(([key]) => [key, key === 'all' ? allBookings.length : allBookings.filter((b) => roleOf(b) === key).length]));
  const roleScoped = mode === 'admin' && roleTab !== 'all' ? allBookings.filter((b) => roleOf(b) === roleTab) : allBookings;
  const scopedCounts = {
    all: roleScoped.length,
    pending: roleScoped.filter((b) => stateOf(b) === 'pending').length,
    approved: roleScoped.filter((b) => isApprovedState(stateOf(b))).length,
    rejected: roleScoped.filter((b) => stateOf(b) === 'rejected').length,
    cancelled: roleScoped.filter((b) => stateOf(b) === 'cancelled').length
  };
  const adminStatus = ['pending', 'approved', 'rejected', 'cancelled'].includes(filter) ? filter : 'all';
  const adminRows = roleScoped.filter((b) => adminStatus === 'all' || (adminStatus === 'approved' ? isApprovedState(stateOf(b)) : stateOf(b) === adminStatus));
  const statusTabs = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];
  const title = mode === 'admin' ? 'All Campus Bookings' : isFacultyApprovals ? 'Student Approvals' : 'My Bookings';
  const subtitle = mode === 'admin'
    ? 'Campus-wide requests across all users with pending approvals at the top.'
    : isFacultyApprovals
      ? 'Pending student booking requests awaiting your decision.'
      : 'Your requests and their current status.';
  return <section className="card panel-card" id="bookingsPanel">
    <div className="panel-head"><div><h2>{title}<button type="button" className="icon-btn" disabled={loading} onClick={onRefresh} aria-label="Refresh bookings" title="Refresh"><Icon name="refresh" /></button></h2><p>{subtitle}</p></div></div>
    <div className="panel-body">
      {error && <div className="alert bad" role="alert">{error}</div>}
      {mode === 'admin' && <div className="admin-role-filter">
        <div className="tabs-role-label" id="roleFilterLabel">User Role</div>
        <div className="tabs tabs-role" role="group" aria-labelledby="roleFilterLabel">{roleTabs.map(([key, label]) => <button type="button" key={key} className="tab" aria-pressed={roleTab === key} onClick={() => setRoleTab(key)}>{label} <span className="count-pill">{roleCounts[key]}</span></button>)}</div>
      </div>}
      {mode === 'admin' && <div className="tabs-status" role="group" aria-label="Filter bookings by status"><span className="tabs-status-label">Status:</span>{statusTabs.map(([key, label]) => <button type="button" key={key} className="status-chip" aria-pressed={adminStatus === key} onClick={() => setFilter(key)}>{label} <span className="count-pill">{scopedCounts[key]}</span></button>)}</div>}
      {mode !== 'admin' && showTabs && <div className="tabs" role="group" aria-label="Filter bookings by status">{tabs.map(([key, label]) => <button type="button" key={key} className="tab" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <span className="count-pill">{counts[key]}</span></button>)}</div>}
      {showReviewerCols && counts.pending > 0 && <div className={`queue-banner${isFacultyApprovals ? ' queue-banner-compact' : ''}`}><strong>{counts.pending} {counts.pending === 1 ? 'request is' : 'requests are'} waiting for your decision.</strong></div>}
      {mode === 'mine' ? <MyBookingsList bookings={bookings} loading={loading} onCancel={onCancel} decisionBusy={decisionBusy} emptyText={allBookings.length ? 'No bookings match this filter.' : 'You have not booked anything yet. Browse resources to get started.'} /> : mode === 'admin' ? <AdminBookingsTable bookings={adminRows} loading={loading} emptyText={allBookings.length ? 'No bookings match this filter.' : 'No bookings yet.'} onCancel={onCancel} onDecision={onDecision} onRequestReject={onRequestReject} decisionBusy={decisionBusy} /> : <StudentApprovalsTable bookings={bookings} loading={loading} emptyText="No pending student requests." canReview={canReview} onDecision={onDecision} onRequestReject={onRequestReject} decisionBusy={decisionBusy} />}
      {!loading && allBookings.length > 0 && <div className="list-foot">Showing {mode === 'admin' ? adminRows.length : bookings.length} of {allBookings.length} {allBookings.length === 1 ? 'request' : 'requests'}</div>}
    </div>
    {mode === 'mine' && <div className="limit-note">Your booking limit: {maxHours} hours per request.</div>}
  </section>;
}

function MaintenancePanel({ reports, loading, error, onRefresh }) {
  return <section className="panel"><div className="panel-head"><div><h2>Maintenance reports</h2><p>Inspection and repair records for campus equipment.</p></div><button className="btn btn-ghost btn-xs" type="button" disabled={loading} onClick={onRefresh}>Refresh</button></div><div className="panel-body">
    {error && <div className="alert warn">Maintenance reports are unavailable: {error}</div>}
    <div className="table-wrap"><table className="stack" aria-label="Maintenance reports"><thead><tr><th>Report</th><th>Equipment</th><th>Issue</th><th>Severity</th><th>Status</th><th>Inspected</th><th>Technician</th></tr></thead><tbody>
      {loading ? <tr><td className="state-cell" colSpan="7">Loading maintenance reports…</td></tr> : reports.length ? reports.map((report) => <tr key={report.report_id || report._id}><td data-label="Report"><span className="id-cell">{report.report_id}</span></td><td data-label="Equipment"><div className="res-name">{report.resource_name}</div><span className="code-tag">{report.resource_code}</span></td><td data-label="Issue">{report.issue_summary || '—'}</td><td data-label="Severity"><span className={`badge ${['high', 'critical'].includes(String(report.severity).toLowerCase()) ? 'bad' : String(report.severity).toLowerCase() === 'medium' ? 'warn' : 'neutral'}`}>{report.severity || 'Unspecified'}</span></td><td data-label="Status"><span className="badge neutral">{String(report.status || 'Unknown').replaceAll('_', ' ')}</span></td><td data-label="Inspected">{report.inspection_date ? dateTime(report.inspection_date) : '—'}</td><td data-label="Technician">{typeof report.technician === 'string' ? report.technician : report.technician?.name || '—'}</td></tr>) : <tr><td className="state-cell" colSpan="7">{error ? 'Reports could not be loaded.' : 'No maintenance reports found.'}</td></tr>}
    </tbody></table></div>
  </div></section>;
}

const REJECT_QUICK_PICKS = [
  'Priority faculty session',
  'Schedule conflict',
  'Maintenance scheduled',
  'Incomplete purpose details'
];

function RejectBookingDialog({ booking, busy, onClose, onConfirm }) {
  const dialogRef = useRef(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (booking) {
      setReason('');
      setError('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [booking]);

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Please enter a short reason for rejection.');
      return;
    }
    onConfirm(trimmed);
  }

  return (
    <dialog
      ref={dialogRef}
      className="reject-dialog"
      aria-labelledby="rejectDialogTitle"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      {booking && (
        <form onSubmit={handleSubmit}>
          <h2 id="rejectDialogTitle">Reject booking #{booking.booking_id}</h2>
          <p>
            {booking.resource_name || 'Campus resource'}
            {booking.booked_by || booking.full_name ? ` · ${booking.booked_by || booking.full_name}` : ''}
          </p>
          <div className="chip-row" aria-label="Quick rejection reasons">
            <span>Quick pick:</span>
            {REJECT_QUICK_PICKS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="chip"
                disabled={busy}
                onClick={() => {
                  setReason(preset);
                  setError('');
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="field">
            <label htmlFor="rejectReasonInput">Reason for rejection</label>
            <textarea
              id="rejectReasonInput"
              rows={3}
              maxLength={255}
              placeholder="Reason for rejection"
              value={reason}
              disabled={busy}
              aria-invalid={Boolean(error)}
              onChange={(event) => {
                setReason(event.target.value);
                if (error) setError('');
              }}
              autoFocus
            />
            <div className="char-count">{reason.length}/255</div>
            {error && <div className="field-error" role="alert">{error}</div>}
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-danger" disabled={busy}>
              {busy ? 'Rejecting…' : 'Confirm rejection'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
