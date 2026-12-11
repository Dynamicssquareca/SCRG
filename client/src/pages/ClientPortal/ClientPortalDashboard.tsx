import React, { useState, useEffect, useMemo } from 'react';
import { DatePicker, Table, Button, message, Modal, Select, Input, Radio, Form } from 'antd';
import {
  DownloadOutlined,
  LogoutOutlined,
  UserOutlined,
  ClockCircleOutlined,
  MessageOutlined,
  SendOutlined,
  CheckCircleOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './ClientPortalDashboard.css';

interface DashboardData {
  clientInfo: {
    client_name: string;
    account_manager: string;
    customer_success_mgr: string;
    tool_version: string;
    contract_start_date: string;
    contract_end_date: string;
    disable_all_time_view?: boolean;
  };
  hoursDetails: {
    totalContracted: number;
    previousBalance: number;
    hoursConsumed: number;
    hoursOnOpen: number;
    currentBalance: number;
  };
  ticketSummary: {
    totalOpened: number;
    totalClosed: number;
    pending: number;
  };
  openCases: any[];
  resolvedCases: any[];
  hasReport: boolean;
  reportId: string | null;
}

const ClientPortalDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(dayjs());
  const [allTime, setAllTime] = useState(false);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [previewingPdf, setPreviewingPdf] = useState(false);

  // Common Support Reachout Card State
  const [commonCaseNumber, setCommonCaseNumber] = useState<string | undefined>(undefined);
  const [commonAgent, setCommonAgent] = useState<'Customer success manager' | 'Account manager'>('Customer success manager');
  const [commonComment, setCommonComment] = useState('');
  const [submittingCommon, setSubmittingCommon] = useState(false);

  // Success popup state
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successAgent, setSuccessAgent] = useState('');
  const [successCaseNumber, setSuccessCaseNumber] = useState('');

  // Details Modal state
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [detailsModalTitle, setDetailsModalTitle] = useState('');
  const [detailsModalData, setDetailsModalData] = useState<any[]>([]);
  const [detailsModalColumns, setDetailsModalColumns] = useState<any[]>([]);

  const allCaseOptions = useMemo(() => {
    if (!data) return [];
    const optionsMap = new Map();
    data.openCases.forEach((c) => {
      optionsMap.set(c.case_number, {
        value: c.case_number,
        label: `${c.case_number} - ${c.subject || 'No Subject'}`,
      });
    });
    data.resolvedCases.forEach((c) => {
      optionsMap.set(c.case_number, {
        value: c.case_number,
        label: `${c.case_number} - ${c.subject || 'No Subject'} (Resolved)`,
      });
    });
    return Array.from(optionsMap.values());
  }, [data]);

  const handleCommonSubmit = async () => {
    if (!commonCaseNumber) {
      message.error('Please select a ticket.');
      return;
    }
    if (!commonComment.trim()) {
      message.error('Please enter your comment/message.');
      return;
    }
    setSubmittingCommon(true);
    try {
      await api.post('/client-portal/reachout', {
        case_number: commonCaseNumber,
        assigned_to: commonAgent,
        comment: commonComment,
      });

      // Show success popup
      setSuccessAgent(commonAgent);
      setSuccessCaseNumber(commonCaseNumber);
      setSuccessModalOpen(true);

      // Reset form
      setCommonCaseNumber(undefined);
      setCommonComment('');
      setCommonAgent('Customer success manager');
    } catch (err: any) {
      message.error(err.response?.data?.error?.message || 'Failed to submit reachout request');
    } finally {
      setSubmittingCommon(false);
    }
  };

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      if (allTime) {
        const res = await api.get(`/client-portal/dashboard?allTime=true`);
        setData(res.data.data);
      } else {
        const month = selectedMonth.month() + 1;
        const year = selectedMonth.year();
        const res = await api.get(`/client-portal/dashboard?month=${month}&year=${year}`);
        setData(res.data.data);
      }
    } catch (err: any) {
      if (allTime && err.response?.status === 403) {
        message.warning('All Time view is disabled for your account.');
        setAllTime(false);
        return;
      }
      message.error(err.response?.data?.error?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (data?.clientInfo?.disable_all_time_view && allTime) {
      setAllTime(false);
    }
  }, [data?.clientInfo?.disable_all_time_view, allTime]);

  useEffect(() => {
    fetchDashboard();
  }, [selectedMonth, allTime]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = allTime
        ? `/client-portal/report/download?allTime=true`
        : `/client-portal/report/download?month=${selectedMonth.month() + 1}&year=${selectedMonth.year()}`;
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(
        new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      );
      const link = document.createElement('a');
      link.href = blobUrl;
      const disposition = res.headers['content-disposition'];
      const filename = disposition
        ? disposition.split('filename=')[1]?.replace(/"/g, '')
        : allTime
          ? `Support_Report_All_Time.xlsx`
          : `Report_${selectedMonth.month() + 1}_${selectedMonth.year()}.xlsx`;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      message.success('Excel report downloaded successfully!');
    } catch {
      message.error(allTime ? 'Failed to generate All-Time Excel report.' : 'Report not available for this period yet.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const url = allTime
        ? `/client-portal/report/download?format=pdf&allTime=true`
        : `/client-portal/report/download?month=${selectedMonth.month() + 1}&year=${selectedMonth.year()}&format=pdf`;
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const disposition = res.headers['content-disposition'];
      const filename = disposition
        ? disposition.split('filename=')[1]?.replace(/"/g, '')
        : allTime ? `Support_Report_All_Time.pdf` : `Support_Report_${selectedMonth.month() + 1}_${selectedMonth.year()}.pdf`;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      message.success('PDF Report downloaded successfully!');
    } catch {
      message.error('PDF Report not available for this period.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePreviewPdf = async () => {
    setPreviewingPdf(true);
    try {
      const url = allTime
        ? `/client-portal/report/download?format=pdf&allTime=true`
        : `/client-portal/report/download?month=${selectedMonth.month() + 1}&year=${selectedMonth.year()}&format=pdf`;
      const res = await api.get(url, { responseType: 'blob' });
      const file = new Blob([res.data], { type: 'application/pdf' });
      const fileURL = URL.createObjectURL(file);
      window.open(fileURL, '_blank');
      message.success('PDF preview opened in a new tab!');
    } catch {
      message.error('Failed to preview PDF report.');
    } finally {
      setPreviewingPdf(false);
    }
  };

  const formatDate = (d: any) => {
    if (!d) return '-';
    return dayjs(d).format('DD-MM-YYYY');
  };

  // Open tickets table columns
  const openColumns = [
    { title: 'S.No.', dataIndex: 'sno', key: 'sno', width: 50, align: 'center' as const },
    { title: 'Case Number', dataIndex: 'case_number', key: 'case_number', width: 140, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span> },
    { title: 'Contact', dataIndex: 'contact', key: 'contact', width: 120 },
    { title: 'Subject', dataIndex: 'subject', key: 'subject' },
    { title: 'Created On', dataIndex: 'created_on', key: 'created_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
    { title: 'Hours', dataIndex: 'hours', key: 'hours', width: 70, align: 'center' as const, render: (v: number) => v.toFixed(2) },
    { title: 'Consultant Ass.', dataIndex: 'consultant', key: 'consultant', width: 130 },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 110,
      render: (s: string) => (
        <span className="cp-status-badge in-progress">
          <span className="cp-status-dot" />
          {s || 'In Progress'}
        </span>
      ),
    }
  ];

  // Resolved tickets table columns
  const resolvedColumns = [
    { title: 'S.No.', dataIndex: 'sno', key: 'sno', width: 50, align: 'center' as const },
    { title: 'Case Number', dataIndex: 'case_number', key: 'case_number', width: 140, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span> },
    { title: 'Contact', dataIndex: 'contact', key: 'contact', width: 120 },
    { title: 'Subject', dataIndex: 'subject', key: 'subject' },
    { title: 'Created On', dataIndex: 'created_on', key: 'created_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
    { title: 'Resolved On', dataIndex: 'resolved_on', key: 'resolved_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
    { title: 'Consultant Ass.', dataIndex: 'consultant', key: 'consultant', width: 130 },
    { title: 'Hours', dataIndex: 'hours', key: 'hours', width: 70, align: 'center' as const, render: (v: number) => v.toFixed(2) }
  ];

  const handleSummaryCardClick = (type: 'opened' | 'closed' | 'pending') => {
    if (!data) return;

    if (type === 'opened') {
      const openedThisMonth = [...data.openCases, ...data.resolvedCases]
        .filter((c: any) => {
          if (!c.created_on) return false;
          const created = dayjs(c.created_on);
          return created.month() === selectedMonth.month() && created.year() === selectedMonth.year();
        })
        .map((c, i) => ({ ...c, sno: i + 1 }));

      const cols = [
        { title: 'S.No.', dataIndex: 'sno', key: 'sno', width: 50, align: 'center' as const },
        { title: 'Case Number', dataIndex: 'case_number', key: 'case_number', width: 140, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span> },
        { title: 'Contact', dataIndex: 'contact', key: 'contact', width: 120 },
        { title: 'Subject', dataIndex: 'subject', key: 'subject' },
        { title: 'Created On', dataIndex: 'created_on', key: 'created_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
        { title: 'Hours', dataIndex: 'hours', key: 'hours', width: 70, align: 'center' as const, render: (v: number) => v.toFixed(2) },
        { title: 'Consultant Ass.', dataIndex: 'consultant', key: 'consultant', width: 130 },
        {
          title: 'Status', dataIndex: 'status', key: 'status', width: 110,
          render: (s: string, record: any) => {
            const isClosed = record.resolved_on || (s && (s.toLowerCase().includes('resolved') || s.toLowerCase().includes('closed') || s.toLowerCase().includes('problem solved')));
            return (
              <span className={`cp-status-badge ${isClosed ? 'resolved' : 'in-progress'}`}>
                <span className="cp-status-dot" />
                {isClosed ? (s || 'Resolved') : (s || 'In Progress')}
              </span>
            );
          },
        }
      ];

      setDetailsModalTitle(`Tickets Open This Month (${openedThisMonth.length})`);
      setDetailsModalColumns(cols);
      setDetailsModalData(openedThisMonth);
      setDetailsModalOpen(true);

    } else if (type === 'closed') {
      const closedThisMonth = data.resolvedCases.map((c, i) => ({ ...c, sno: i + 1 }));

      const cols = [
        { title: 'S.No.', dataIndex: 'sno', key: 'sno', width: 50, align: 'center' as const },
        { title: 'Case Number', dataIndex: 'case_number', key: 'case_number', width: 140, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span> },
        { title: 'Contact', dataIndex: 'contact', key: 'contact', width: 120 },
        { title: 'Subject', dataIndex: 'subject', key: 'subject' },
        { title: 'Created On', dataIndex: 'created_on', key: 'created_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
        { title: 'Resolved On', dataIndex: 'resolved_on', key: 'resolved_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
        { title: 'Consultant Ass.', dataIndex: 'consultant', key: 'consultant', width: 130 },
        { title: 'Hours', dataIndex: 'hours', key: 'hours', width: 70, align: 'center' as const, render: (v: number) => v.toFixed(2) }
      ];

      setDetailsModalTitle(`Tickets Closed This Month (${closedThisMonth.length})`);
      setDetailsModalColumns(cols);
      setDetailsModalData(closedThisMonth);
      setDetailsModalOpen(true);

    } else if (type === 'pending') {
      const pendingCases = data.openCases.map((c, i) => ({ ...c, sno: i + 1 }));

      const cols = [
        { title: 'S.No.', dataIndex: 'sno', key: 'sno', width: 50, align: 'center' as const },
        { title: 'Case Number', dataIndex: 'case_number', key: 'case_number', width: 140, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span> },
        { title: 'Contact', dataIndex: 'contact', key: 'contact', width: 120 },
        { title: 'Subject', dataIndex: 'subject', key: 'subject' },
        { title: 'Created On', dataIndex: 'created_on', key: 'created_on', width: 110, render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{formatDate(v)}</span> },
        { title: 'Hours', dataIndex: 'hours', key: 'hours', width: 70, align: 'center' as const, render: (v: number) => v.toFixed(2) },
        { title: 'Consultant Ass.', dataIndex: 'consultant', key: 'consultant', width: 130 },
        {
          title: 'Status', dataIndex: 'status', key: 'status', width: 110,
          render: (s: string) => (
            <span className="cp-status-badge in-progress">
              <span className="cp-status-dot" />
              {s || 'In Progress'}
            </span>
          ),
        }
      ];

      setDetailsModalTitle(`All Pending Tickets (${pendingCases.length})`);
      setDetailsModalColumns(cols);
      setDetailsModalData(pendingCases);
      setDetailsModalOpen(true);
    }
  };

  if (loading) {
    return (
      <div className="cp-root">
        <div className="cp-loading">
          <div className="cp-spinner" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { clientInfo, hoursDetails, ticketSummary, openCases, resolvedCases } = data;

  return (
    <div className="cp-root">
      {/* ── Header ── */}
      <header className="cp-header">
        <div className="cp-header-brand">
          <div className="cp-header-logo">
            <svg width="20" height="20" viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M 35 60 
                       L 260 60 
                       C 320 60 350 130 350 250 
                       C 350 370 320 440 260 440 
                       L 10 440 
                       L 10 190 
                       L 85 165 
                       L 85 365 
                       L 220 365 
                       C 255 365 275 310 275 250 
                       C 275 190 255 135 220 135 
                       L 85 135 
                       L 10 135 
                       Z"
                fill="white" />
              <rect x="390" y="340" width="100" height="100" fill="#E8363D" />
            </svg>
          </div>
          <div>
            <div className="cp-header-title">Support Desk</div>
            <div className="cp-header-subtitle">Dynamics Square™</div>
          </div>
        </div>
        <div className="cp-header-right">
          {/* All Time / Month toggle */}
          {!clientInfo.disable_all_time_view && (
            <div className="cp-view-toggle">
              <button
                className={`cp-toggle-btn${!allTime ? ' active' : ''}`}
                onClick={() => setAllTime(false)}
                title="Filter by selected month"
              >
                Monthly
              </button>
              <button
                className={`cp-toggle-btn${allTime ? ' active' : ''}`}
                onClick={() => setAllTime(true)}
                title="Show all-time data"
              >
                All Time
              </button>
            </div>
          )}
          <div className="cp-month-picker" style={{ opacity: allTime ? 0.4 : 1, pointerEvents: allTime ? 'none' : 'auto' }}>
            <DatePicker
              picker="month"
              value={selectedMonth}
              onChange={(val) => val && setSelectedMonth(val)}
              allowClear={false}
              format="MMMM YYYY"
            />
          </div>
          <button className="cp-logout-btn" onClick={logout}>
            <LogoutOutlined /> Logout
          </button>
        </div>
      </header>

      {/* ── Content ── */}
      <main className="cp-content">
        {/* Welcome Banner */}
        <div className="cp-welcome-banner cp-fade-in">
          <h1 className="cp-welcome-title">{clientInfo.client_name}</h1>
          <p className="cp-welcome-sub">
            Welcome back, {user?.fullName}
          </p>
        </div>

        {/* Ticket Summary */}
        <div className="cp-summary-grid cp-fade-in cp-fade-in-delay-1">
          <div
            className="cp-summary-card opened cp-summary-card-clickable"
            onClick={() => handleSummaryCardClick('opened')}
            title="Click to view details"
          >
            <div className="cp-summary-number">{ticketSummary.totalOpened}</div>
            <div className="cp-summary-label">{allTime ? 'Total Tickets All Time' : 'Tickets Open This Month'}</div>
            <div className="cp-summary-card-hint">Click to view ↗</div>
          </div>
          <div
            className="cp-summary-card closed cp-summary-card-clickable"
            onClick={() => handleSummaryCardClick('closed')}
            title="Click to view details"
          >
            <div className="cp-summary-number">{ticketSummary.totalClosed}</div>
            <div className="cp-summary-label">{allTime ? 'Total Tickets Resolved' : 'Tickets Closed This Month'}</div>
            <div className="cp-summary-card-hint">Click to view ↗</div>
          </div>
          <div
            className="cp-summary-card pending cp-summary-card-clickable"
            onClick={() => handleSummaryCardClick('pending')}
            title="Click to view details"
          >
            <div className="cp-summary-number">{ticketSummary.pending}</div>
            <div className="cp-summary-label">All Pending Tickets</div>
            <div className="cp-summary-card-hint">Click to view ↗</div>
          </div>
        </div>

        {/* Account Details + Hours Details + Support Reachout */}
        <div className="cp-info-grid three-cols cp-fade-in cp-fade-in-delay-2">
          {/* Account Details */}
          <div className="cp-glass-card">
            <div className="cp-info-card-header">
              <div className="cp-info-card-icon account">
                <UserOutlined />
              </div>
              <div className="cp-info-card-title">Account Details</div>
            </div>

            {clientInfo.account_manager && (
              <div className="cp-info-row">
                <span className="cp-info-label">Account Manager</span>
                <span className="cp-info-value">{clientInfo.account_manager}</span>
              </div>
            )}
            {clientInfo.customer_success_mgr && (
              <div className="cp-info-row">
                <span className="cp-info-label">Customer Success Manager</span>
                <span className="cp-info-value">{clientInfo.customer_success_mgr}</span>
              </div>
            )}
            {clientInfo.tool_version && (
              <div className="cp-info-row">
                <span className="cp-info-label">Solution</span>
                <span className="cp-info-value">{clientInfo.tool_version}</span>
              </div>
            )}
            {clientInfo.contract_start_date && (
              <div className="cp-info-row">
                <span className="cp-info-label">Start Date</span>
                <span className="cp-info-value">{formatDate(clientInfo.contract_start_date)}</span>
              </div>
            )}
            {clientInfo.contract_end_date && (
              <div className="cp-info-row">
                <span className="cp-info-label">End Date</span>
                <span className="cp-info-value">{formatDate(clientInfo.contract_end_date)}</span>
              </div>
            )}
          </div>

          {/* Hours Details */}
          <div className="cp-glass-card">
            <div className="cp-info-card-header">
              <div className="cp-info-card-icon hours">
                <ClockCircleOutlined />
              </div>
              <div className="cp-info-card-title">Hours Details</div>
            </div>
            <div className="cp-info-row">
              <span className="cp-info-label">Total Contracted Hours</span>
              <span className="cp-info-value number">{hoursDetails.totalContracted}</span>
            </div>
            {!allTime && (
            <div className="cp-info-row">
              <span className="cp-info-label">Previous Balance Hours</span>
              <span className="cp-info-value number">{hoursDetails.previousBalance}</span>
            </div>
            )}
            <div className="cp-info-row">
              <span className="cp-info-label">{allTime ? 'Hours Consumed (Closed Tickets)' : 'Hours Consumed This Month'}</span>
              <span className="cp-info-value number">{hoursDetails.hoursConsumed}</span>
            </div>
            <div className="cp-info-row">
              <span className="cp-info-label">Hours Allotted to Open Tickets</span>
              <span className="cp-info-value number">{hoursDetails.hoursOnOpen}</span>
            </div>
            <div className="cp-info-row">
              <span className="cp-info-label" style={{ fontWeight: 700, color: '#34D399' }}>Current Balance Hours</span>
              <span className="cp-info-value number" style={{ color: '#34D399', fontSize: 18 }}>{hoursDetails.currentBalance}</span>
            </div>
          </div>

          {/* Quick Support Reachout Common Box */}
          <div className="cp-glass-card cp-reachout-card">
            <div className="cp-info-card-header">
              <div className="cp-info-card-icon reachout">
                <MessageOutlined style={{ color: 'var(--cp-accent)' }} />
              </div>
              <div className="cp-info-card-title">Quick Support Reachout</div>
            </div>
            <Form layout="vertical" onFinish={handleCommonSubmit} style={{ marginTop: 8 }}>
              <Form.Item label={<span className="cp-form-label">Select Ticket</span>} required style={{ marginBottom: 10 }}>
                <Select
                  showSearch
                  placeholder="Choose ticket number..."
                  optionFilterProp="label"
                  options={allCaseOptions}
                  value={commonCaseNumber}
                  onChange={setCommonCaseNumber}
                  popupClassName="cp-select-dropdown-dark"
                  className="cp-select-dark"
                />
              </Form.Item>
              <Form.Item label={<span className="cp-form-label">Who to Contact</span>} required style={{ marginBottom: 10 }}>
                <Radio.Group value={commonAgent} onChange={(e) => setCommonAgent(e.target.value)} className="cp-radio-dark">
                  <Radio value="Customer success manager">Customer success manager</Radio>
                  <Radio value="Account manager">Account manager</Radio>
                </Radio.Group>
              </Form.Item>
              <Form.Item label={<span className="cp-form-label">Comment / Message</span>} required style={{ marginBottom: 12 }}>
                <Input.TextArea
                  rows={2}
                  placeholder="Enter comment or query..."
                  value={commonComment}
                  onChange={(e) => setCommonComment(e.target.value)}
                  className="cp-textarea-dark"
                />
              </Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                loading={submittingCommon}
                icon={<SendOutlined />}
                className="cp-submit-btn-dark"
                block
              >
                Send Request
              </Button>
            </Form>
          </div>
        </div>

        {/* Open Tickets Report */}
        <div className="cp-table-section cp-fade-in cp-fade-in-delay-3">
          <div className="cp-table-header">
            <div className="cp-table-title">
              <span className="cp-table-title-dot open" />
              <span className="cp-table-title-text">{allTime ? 'All Open Tickets' : 'Open Tickets Report'}</span>
            </div>
            <div className="cp-btn-group">
              {/* All-time downloads */}
              {allTime && (
                <>
                  <button
                    className="cp-dl-btn cp-dl-excel"
                    onClick={handleDownload}
                    disabled={downloading}
                    title="Download All Time Excel Report"
                  >
                    <DownloadOutlined />
                    {downloading ? 'Downloading…' : 'Excel'}
                  </button>
                  <button
                    className="cp-dl-btn cp-dl-pdf"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf}
                    title="Download All Time PDF Report"
                  >
                    <DownloadOutlined />
                    {downloadingPdf ? 'Downloading…' : 'All Time PDF'}
                  </button>
                  <button
                    className="cp-dl-btn cp-dl-preview"
                    onClick={handlePreviewPdf}
                    disabled={previewingPdf}
                    title="Preview All Time PDF in new tab"
                  >
                    <EyeOutlined />
                    {previewingPdf ? 'Loading…' : 'Preview'}
                  </button>
                </>
              )}
              {/* Month-specific downloads — shown only when hasReport and not all-time */}
              {!allTime && data.hasReport && (
                <>
                  <button
                    className="cp-dl-btn cp-dl-excel"
                    onClick={handleDownload}
                    disabled={downloading}
                    title="Download Excel Report"
                  >
                    <DownloadOutlined />
                    {downloading ? 'Downloading…' : 'Excel'}
                  </button>
                  <button
                    className="cp-dl-btn cp-dl-pdf"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf}
                    title="Download PDF Report"
                  >
                    <DownloadOutlined />
                    {downloadingPdf ? 'Downloading…' : 'PDF'}
                  </button>
                  <button
                    className="cp-dl-btn cp-dl-preview"
                    onClick={handlePreviewPdf}
                    disabled={previewingPdf}
                    title="Preview PDF in new tab"
                  >
                    <EyeOutlined />
                    {previewingPdf ? 'Loading…' : 'Preview'}
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="cp-dark-table">
            <Table
              columns={openColumns}
              dataSource={openCases}
              rowKey="case_number"
              pagination={false}
              size="small"
              locale={{ emptyText: 'No open tickets for this period' }}
            />
          </div>
        </div>

        {/* Resolved Tickets Report */}
        <div className="cp-table-section cp-fade-in cp-fade-in-delay-4">
          <div className="cp-table-header">
            <div className="cp-table-title">
              <span className="cp-table-title-dot resolved" />
              <span className="cp-table-title-text">{allTime ? 'All Resolved Tickets' : 'Resolved Tickets Report'}</span>
            </div>
          </div>
          <div className="cp-dark-table resolved-table">
            <Table
              columns={resolvedColumns}
              dataSource={resolvedCases}
              rowKey="case_number"
              pagination={false}
              size="small"
              locale={{ emptyText: <span style={{ color: 'rgba(241,245,249,0.35)' }}>No resolved tickets for this period</span> }}
              style={{ background: 'transparent' }}
            />
          </div>
        </div>
      </main>

      {/* ── Request Submitted Success Modal ── */}
      <Modal
        open={successModalOpen}
        onOk={() => setSuccessModalOpen(false)}
        onCancel={() => setSuccessModalOpen(false)}
        okText="Close"
        cancelButtonProps={{ style: { display: 'none' } }}
        centered
        className="cp-modal-dark"
        footer={null}
        width={420}
      >
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '32px 16px 24px',
          textAlign: 'center',
        }}>
          {/* Animated success icon */}
          <div style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, rgba(52,211,153,0.2), rgba(16,185,129,0.1))',
            border: '2px solid rgba(52,211,153,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20,
            boxShadow: '0 0 24px rgba(52,211,153,0.2)',
          }}>
            <CheckCircleOutlined style={{ fontSize: 36, color: '#34D399' }} />
          </div>

          <h2 style={{
            margin: '0 0 8px',
            color: '#f1f5f9',
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: '-0.3px',
          }}>
            Request Submitted Successfully!
          </h2>

          <p style={{
            margin: '0 0 6px',
            color: 'rgba(241,245,249,0.65)',
            fontSize: 14,
            lineHeight: 1.6,
          }}>
            Your support request for ticket
          </p>
          <span style={{
            display: 'inline-block',
            background: 'rgba(99,102,241,0.15)',
            border: '1px solid rgba(99,102,241,0.3)',
            borderRadius: 8,
            padding: '4px 14px',
            color: '#818CF8',
            fontFamily: 'monospace',
            fontWeight: 700,
            fontSize: 15,
            marginBottom: 12,
          }}>
            {successCaseNumber}
          </span>
          <p style={{
            margin: '0 0 24px',
            color: 'rgba(241,245,249,0.65)',
            fontSize: 14,
            lineHeight: 1.6,
          }}>
            has been sent to your <strong style={{ color: '#FB923C' }}>{successAgent}</strong>.<br />
            They will get back to you shortly.
          </p>

          <button
            onClick={() => setSuccessModalOpen(false)}
            style={{
              background: 'linear-gradient(135deg, #6366F1, #818CF8)',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '10px 32px',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(99,102,241,0.3)',
              transition: 'opacity 0.2s',
            }}
          >
            Got it, thanks!
          </button>
        </div>
      </Modal>

      {/* ── Ticket Details Modal ── */}
      <Modal
        open={detailsModalOpen}
        title={<span className="cp-modal-title">{detailsModalTitle}</span>}
        onCancel={() => setDetailsModalOpen(false)}
        centered
        className="cp-modal-dark cp-details-modal"
        footer={null}
        width={1300}
      >
        <div className="cp-dark-table" style={{ marginTop: 16 }}>
          <Table
            columns={detailsModalColumns}
            dataSource={detailsModalData}
            rowKey="case_number"
            pagination={{
              pageSize: 5,
              showSizeChanger: false,
              hideOnSinglePage: true,
            }}
            size="small"
          />
        </div>
      </Modal>
    </div>
  );
};

export default ClientPortalDashboard;
