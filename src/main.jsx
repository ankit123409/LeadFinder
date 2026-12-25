import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Building2, Check, ChevronRight, ExternalLink, Filter, Globe, Mail, MapPin,
  MessageCircle, Phone, Search, Send, X, Loader2, RefreshCw, Users
} from 'lucide-react';
import './style.css';

const API = '/api/find-businesses';
const SEND_EMAIL_API = '/api/send-email';
const WHATSAPP_STORAGE_KEY = 'leadfinder.whatsappOutreach';
const EMAIL_STORAGE_KEY = 'leadfinder.emailOutreach';
const PORTFOLIO = 'https://www.ankitdeveloper.in/';

function isIndianLocation(city = '', address = '') {
  return /\b(india|bharat|gujarat|maharashtra|rajasthan|madhya pradesh|uttar pradesh|goa|karnataka|kerala|tamil nadu|telangana|andhra pradesh|punjab|haryana|delhi|west bengal|odisha|assam|bihar|jharkhand|chhattisgarh|uttarakhand|himachal pradesh|vapi)\b/i.test(`${city} ${address}`);
}

function normalizeWhatsAppPhone(phone, city, address) {
  if (typeof phone !== 'string' && typeof phone !== 'number') return '';
  const raw = String(phone).trim();
  const explicitlyInternational = /^\s*(?:\+|00)/.test(raw);
  let digits = raw.replace(/\D/g, '');
  if (/^\s*00/.test(raw)) digits = digits.slice(2);
  const indianCountryCodePresent = digits.startsWith('91') && digits.length === 12;

  if (isIndianLocation(city, address)) {
    if (digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) digits = `91${digits}`;
    else if (!(digits.length === 12 && digits.startsWith('91')) && !explicitlyInternational) return '';
  } else if (!explicitlyInternational && !indianCountryCodePresent) {
    return '';
  }
  return digits.length >= 7 && digits.length <= 15 ? digits : '';
}

function outreachKey(business, city) {
  if (business.placeId) return `place:${business.placeId}`;
  const phone = normalizeWhatsAppPhone(business.phone, city, business.address) || String(business.phone || '').replace(/\D/g, '');
  return `business:${business.name || 'unknown'}:${phone}`;
}

function categoryFor(business, fallback) {
  const value = business.category || business.businessCategory || business.type;
  return typeof value === 'string' && value.trim() ? value : fallback || 'local business';
}

function makeWhatsAppMessage(business, category, city, variant = 0) {
  const name = business.name || 'there';
  const businessCategory = categoryFor(business, category);
  const location = city || 'your area';
  const noWebsite = !business.website;
  const openers = [
    `Hi ${name}! I came across your ${businessCategory} in ${location}.`,
    `Hello ${name}, I was looking at ${businessCategory}s in ${location} and found your business.`,
    `Hi ${name}, reaching out after finding your ${businessCategory} in ${location}.`,
    `Hello ${name}! I noticed your ${businessCategory} serving ${location} and wanted to introduce myself.`
  ];
  const proposals = noWebsite ? [
    'I help local businesses create professional websites to showcase their services and make it easier for customers to find them.',
    'I build websites for local businesses so they can present their services and connect with more customers online.',
    'I work with local businesses on professional websites that give customers a clear place to learn about their services.',
    'I create websites that help businesses share what they offer and make a strong first impression online.'
  ] : [
    'I help local businesses explore thoughtful updates to their website, from mobile experience and design to SEO and customer inquiries.',
    'I work on website design and development, including mobile-friendly experiences, SEO, speed, and ways to support customer inquiries.',
    'I help businesses make the most of their online presence with considered improvements to design, mobile experience, SEO, and speed.',
    'I build and refine business websites, with a focus on clear design, mobile usability, and helping customers get in touch.'
  ];
  const callsToAction = [
    'Would you be open to a short conversation?',
    'Would it be helpful if I shared a few ideas?',
    'If this is relevant, would you be interested in hearing more?',
    'Would you be open to seeing what that could look like for your business?'
  ];
  const offset = Math.abs(variant);
  return `${openers[offset % openers.length]} ${proposals[Math.floor(offset / openers.length) % proposals.length]} You can see my work at ${PORTFOLIO} ${callsToAction[Math.floor(offset / (openers.length * proposals.length)) % callsToAction.length]}`;
}

function makeEmailDraft(business, category, city, variant = 0) {
  const businessCategory = categoryFor(business, category);
  const name = business.name || 'there';
  const subjectOptions = business.website
    ? [`A few website ideas for ${name}`, `Website design ideas for ${name}`, `Helping ${name} make more of its website`]
    : [`A website idea for ${name}`, `A website for ${name} in ${city}`, `Helping ${name} get found online`];
  const bodyOptions = business.website ? [
    `Hi ${name},\n\nI came across your ${businessCategory} in ${city} and wanted to introduce myself. I build and improve websites for local businesses, with a focus on clear design, mobile experience, SEO, speed, and making it easy for customers to enquire. I haven't reviewed your site in detail, but I'd be happy to share a few ideas if that's useful.\n\nYou can see my work at ${PORTFOLIO}\n\nWould you be open to a brief conversation?\n\nBest,\nAnkit`,
    `Hello ${name},\n\nI found your ${businessCategory} while looking at businesses in ${city}. I work on website design and development, helping businesses explore improvements to their design, mobile usability, SEO, and customer inquiry flow without assuming what needs changing.\n\nMy portfolio is here: ${PORTFOLIO}\n\nWould you be interested in a short conversation about your online presence?\n\nBest,\nAnkit`
  ] : [
    `Hi ${name},\n\nI came across your ${businessCategory} in ${city} and wanted to get in touch. I help local businesses create professional websites to showcase their services and give potential customers a simple way to learn more and enquire.\n\nYou can see my work at ${PORTFOLIO}\n\nI have an idea for how a website could present your business. Would you be open to a brief conversation?\n\nBest,\nAnkit`,
    `Hello ${name},\n\nI found your ${businessCategory} in ${city} and thought I'd introduce myself. I build websites for local businesses, helping them present their services clearly and make it easier for customers to connect.\n\nMy portfolio: ${PORTFOLIO}\n\nWould you be open to hearing a few ideas for your business?\n\nBest,\nAnkit`
  ];
  const index = Math.abs(variant) % bodyOptions.length;
  return {
    subject: subjectOptions[Math.abs(variant) % subjectOptions.length],
    text: bodyOptions[index]
  };
}

function readStatusStorage(key) {
  try {
    const saved = window.localStorage.getItem(key);
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error(`Could not load outreach statuses from ${key}:`, error);
    return {};
  }
}

function App() {
  const [city, setCity] = useState('Vapi');
  const [category, setCategory] = useState('phone repair shop');
  const [maxResults, setMaxResults] = useState(20);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailResult, setEmailResult] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [websiteFilter, setWebsiteFilter] = useState('all');
  const [phoneFilter, setPhoneFilter] = useState('all');
  const [emailFilter, setEmailFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [aiMode, setAiMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [drafts, setDrafts] = useState({});
  const [regenerateVersion, setRegenerateVersion] = useState({});
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [modalWhatsAppDraft, setModalWhatsAppDraft] = useState('');
  const [modalEmailSubject, setModalEmailSubject] = useState('');
  const [modalEmailText, setModalEmailText] = useState('');
  const [whatsappStatuses, setWhatsappStatuses] = useState(() => readStatusStorage(WHATSAPP_STORAGE_KEY));
  const [emailStatuses, setEmailStatuses] = useState(() => readStatusStorage(EMAIL_STORAGE_KEY));
  const [queue, setQueue] = useState(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(WHATSAPP_STORAGE_KEY, JSON.stringify(whatsappStatuses));
    } catch (error) {
      console.error('Could not save WhatsApp outreach statuses:', error);
    }
  }, [whatsappStatuses]);

  useEffect(() => {
    try {
      window.localStorage.setItem(EMAIL_STORAGE_KEY, JSON.stringify(emailStatuses));
    } catch (error) {
      console.error('Could not save email outreach statuses:', error);
    }
  }, [emailStatuses]);

  const businesses = Array.isArray(data?.businesses) ? data.businesses : [];
  const getDraft = (business, index = businesses.indexOf(business)) => {
    const key = outreachKey(business, city);
    const variant = regenerateVersion[key] || index;
    const generatedEmail = makeEmailDraft(business, category, city, variant);
    const apiEmailDraft = business.emailDraft;
    return {
      whatsapp: drafts[key]?.whatsapp ?? makeWhatsAppMessage(business, category, city, variant),
      subject: drafts[key]?.subject ?? apiEmailDraft?.subject ?? generatedEmail.subject,
      email: drafts[key]?.email ?? apiEmailDraft?.text ?? apiEmailDraft?.textContent ?? apiEmailDraft?.html ?? generatedEmail.text
    };
  };

  const counts = useMemo(() => ({
    all: businesses.length,
    emails: businesses.filter(business => !!business.email).length,
    phone: businesses.filter(business => !!business.phone).length,
    website: businesses.filter(business => !!business.website).length,
    noWebsite: businesses.filter(business => !business.website).length,
    selected: selectedKeys.size
  }), [businesses, selectedKeys]);

  const filtered = useMemo(() => businesses.filter(business => {
    const key = outreachKey(business, city);
    const query = searchText.trim().toLowerCase();
    const textMatch = !query || [
      business.name, business.phone, business.email, business.address,
      categoryFor(business, category)
    ].some(value => String(value || '').toLowerCase().includes(query));
    const websiteMatch = websiteFilter === 'all' || (websiteFilter === 'yes' ? !!business.website : !business.website);
    const phoneMatch = phoneFilter === 'all' || (phoneFilter === 'yes' ? !!business.phone : !business.phone);
    const emailMatch = emailFilter === 'all' || (emailFilter === 'yes' ? !!business.email : !business.email);
    const channelStatuses = [whatsappStatuses[key], emailStatuses[key]];
    const statusMatch = statusFilter === 'all'
      || (statusFilter === 'pending' && channelStatuses.every(status => !status || status === 'pending'))
      || (statusFilter === 'opened' && channelStatuses.includes('opened'))
      || (statusFilter === 'contacted' && (channelStatuses.includes('contacted') || channelStatuses.includes('sent')))
      || (statusFilter === 'skipped' && channelStatuses.includes('skipped'));
    const legacyMatch = filter === 'all'
      || (filter === 'emails' && !!business.email)
      || (filter === 'noWebsite' && !business.website)
      || (filter === 'website' && !!business.website);
    return textMatch && websiteMatch && phoneMatch && emailMatch && statusMatch && legacyMatch;
  }), [businesses, city, category, searchText, websiteFilter, phoneFilter, emailFilter, statusFilter, whatsappStatuses, emailStatuses, filter]);

  const eligibleWhatsApp = businesses.filter(business => normalizeWhatsAppPhone(business.phone, city, business.address));
  const eligibleEmail = businesses.filter(business => !!business.email);
  const selectedBusinesses = businesses.filter(business => selectedKeys.has(outreachKey(business, city)));
  const selectedWhatsApp = selectedBusinesses.filter(business => normalizeWhatsAppPhone(business.phone, city, business.address));
  const selectedEmail = selectedBusinesses.filter(business => !!business.email);
  const allFilteredSelected = filtered.length > 0 && filtered.every(business => selectedKeys.has(outreachKey(business, city)));
  const activeQueueBusiness = queue?.items[queue.index];

  function setStatus(channel, business, status) {
    const key = outreachKey(business, city);
    if (channel === 'whatsapp') {
      setWhatsappStatuses(current => ({ ...current, [key]: status }));
    } else {
      setEmailStatuses(current => ({ ...current, [key]: status }));
    }
  }

  function openBusiness(business, index) {
    const draft = getDraft(business, index);
    setSelectedBusiness(business);
    setModalWhatsAppDraft(draft.whatsapp);
    setModalEmailSubject(draft.subject);
    setModalEmailText(draft.email);
    setEmailResult(null);
  }

  function saveModalDrafts() {
    if (!selectedBusiness) return;
    const key = outreachKey(selectedBusiness, city);
    setDrafts(current => ({
      ...current,
      [key]: { whatsapp: modalWhatsAppDraft, subject: modalEmailSubject, email: modalEmailText }
    }));
  }

  function regenerateWhatsApp(business, index) {
    const key = outreachKey(business, city);
    const nextVersion = (regenerateVersion[key] ?? index) + 1;
    setRegenerateVersion(current => ({ ...current, [key]: nextVersion }));
    const nextMessage = makeWhatsAppMessage(business, category, city, nextVersion);
    setDrafts(current => ({ ...current, [key]: { ...getDraft(business, index), whatsapp: nextMessage } }));
    if (selectedBusiness && outreachKey(selectedBusiness, city) === key) setModalWhatsAppDraft(nextMessage);
  }

  function regenerateEmail(business, index) {
    const key = outreachKey(business, city);
    const nextVersion = (regenerateVersion[key] ?? index) + 1;
    setRegenerateVersion(current => ({ ...current, [key]: nextVersion }));
    const nextEmail = makeEmailDraft(business, category, city, nextVersion);
    setDrafts(current => ({ ...current, [key]: { ...getDraft(business, index), subject: nextEmail.subject, email: nextEmail.text } }));
    if (selectedBusiness && outreachKey(selectedBusiness, city) === key) {
      setModalEmailSubject(nextEmail.subject);
      setModalEmailText(nextEmail.text);
    }
  }

  function toggleBusiness(business) {
    const key = outreachKey(business, city);
    setSelectedKeys(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleFilteredSelection() {
    setSelectedKeys(current => {
      const next = new Set(current);
      if (allFilteredSelected) filtered.forEach(business => next.delete(outreachKey(business, city)));
      else filtered.forEach(business => next.add(outreachKey(business, city)));
      return next;
    });
  }

  function beginQueue(channel, scope) {
    const candidates = scope === 'all' ? (channel === 'whatsapp' ? eligibleWhatsApp : eligibleEmail)
      : (channel === 'whatsapp' ? selectedWhatsApp : selectedEmail);
    if (!candidates.length) return;
    setQueue({ channel, items: candidates, index: 0 });
  }

  function advanceQueue() {
    setQueue(current => {
      if (!current || current.index >= current.items.length - 1) return null;
      return { ...current, index: current.index + 1 };
    });
  }

  async function sendBusinessEmail() {
    if (!selectedBusiness?.email) return;
    setSendingEmail(true);
    setEmailResult(null);
    try {
      const response = await fetch(SEND_EMAIL_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: selectedBusiness.email, subject: modalEmailSubject, textContent: modalEmailText })
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.error || result.message || `API returned ${response.status}`);
      setEmailResult({ success: true, message: 'Email sent successfully through the configured email service.' });
      setStatus('email', selectedBusiness, 'sent');
      setData(current => current ? {
        ...current,
        businesses: current.businesses?.map(business =>
          outreachKey(business, city) === outreachKey(selectedBusiness, city) ? { ...business, emailSent: true } : business
        )
      } : current);
    } catch (sendError) {
      setEmailResult({ success: false, message: `${sendError.message}. Check that the email API is running and configured.` });
    } finally {
      setSendingEmail(false);
    }
  }

  async function searchBusinesses(sendEmails = false) {
    const isSend = sendEmails;
    isSend ? setSending(true) : setLoading(true);
    setError('');
    try {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city, category, maxResults: Number(maxResults), sendEmails: isSend })
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.message || result.error || `API returned ${response.status}`);
      setData(result);
      setSelectedKeys(new Set());
      setDrafts({});
      setRegenerateVersion({});
      setQueue(null);
    } catch (searchError) {
      setError(`${searchError.message}. Check that the business search service is available.`);
    } finally {
      setLoading(false);
      setSending(false);
    }
  }

  function queueUrl(business) {
    if (!queue) return '';
    const draft = getDraft(business);
    if (queue.channel === 'whatsapp') {
      const phone = normalizeWhatsAppPhone(business.phone, city, business.address);
      return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(draft.whatsapp)}` : '';
    }
    const params = new URLSearchParams({ subject: draft.subject, body: draft.email });
    return `mailto:${encodeURIComponent(business.email)}?${params.toString()}`;
  }

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Building2 size={20}/></span><div><b>LeadFinder</b><small>Business outreach workspace</small></div></div><span className="api-pill"><span className="dot"/> Business API</span></header>
    <main>
      <section className="hero"><div><p className="eyebrow">PROSPECTING WORKSPACE</p><h1>Find <span>local businesses.</span></h1><p className="subtitle">Discover prospects, review their online presence, and prepare outreach.</p></div></section>
      <section className="search-panel"><form onSubmit={event => { event.preventDefault(); searchBusinesses(false); }} className="search-form">
        <label>City<input value={city} onChange={event => setCity(event.target.value)} placeholder="e.g. Vapi" required/></label>
        <label>Business category<input value={category} onChange={event => setCategory(event.target.value)} placeholder="e.g. phone repair shop" required/></label>
        <label className="max-label">Results<input type="number" min="1" max="100" value={maxResults} onChange={event => setMaxResults(event.target.value)} required/></label>
        <button className="primary search-btn" disabled={loading || sending}><Search size={17}/>{loading ? <><Loader2 className="spin"/> Searching</> : 'Find businesses'}</button>
      </form></section>
      {error && <div className="error"><X size={18}/>{error}</div>}
      {data && <>
        <section className="stats">
          <Stat title="Businesses found" value={data.totalFound ?? businesses.length} icon={<Building2/>}/>
          <Stat title="Emails available" value={data.emailsFound ?? counts.emails} icon={<Mail/>}/>
          <Stat title="Without website" value={data.withoutWebsite ?? counts.noWebsite} icon={<Globe/>}/>
          <Stat title="Emails sent" value={data.emailsSent ?? businesses.filter(business => business.emailSent).length} icon={<Send/>}/>
        </section>
        {data.note && <div className="notice">{data.note}</div>}
        <section className="ai-mode-toggle">
          <div><h2>AI Outreach Mode</h2><p>Prepare personalized WhatsApp and email outreach for these results.</p></div>
          <button className={`mode-switch${aiMode ? ' active' : ''}`} role="switch" aria-checked={aiMode} onClick={() => setAiMode(enabled => !enabled)}><span/>{aiMode ? 'Enabled' : 'Enable AI mode'}</button>
        </section>

        {aiMode ? <>
          <section className="ai-center">
            <div className="ai-heading"><div><p className="eyebrow">PERSONALIZED OUTREACH</p><h2>AI Outreach Center</h2><p>Review and edit each draft before opening WhatsApp or your email application.</p></div><span className="ai-badge"><Users size={15}/> {businesses.length} prospects</span></div>
            <div className="stats ai-stats">
              <Stat title="Total businesses found" value={businesses.length} icon={<Building2/>}/>
              <Stat title="Businesses with website" value={counts.website} icon={<Globe/>}/>
              <Stat title="Businesses without website" value={counts.noWebsite} icon={<Globe/>}/>
              <Stat title="Businesses with phone" value={counts.phone} icon={<Phone/>}/>
              <Stat title="Businesses with email" value={counts.emails} icon={<Mail/>}/>
              <Stat title="Selected businesses" value={counts.selected} icon={<Check/>}/>
            </div>
            <div className="outreach-toolbar">
              <button className="primary" onClick={() => beginQueue('whatsapp', 'selected')} disabled={!selectedWhatsApp.length}><MessageCircle size={16}/>WhatsApp selected ({selectedWhatsApp.length})</button>
              <button className="secondary-action" onClick={() => beginQueue('whatsapp', 'all')} disabled={!eligibleWhatsApp.length}><MessageCircle size={16}/>WhatsApp all ({eligibleWhatsApp.length})</button>
              <button className="secondary-action" onClick={() => beginQueue('email', 'selected')} disabled={!selectedEmail.length}><Mail size={16}/>Email selected ({selectedEmail.length})</button>
              <button className="secondary-action" onClick={() => beginQueue('email', 'all')} disabled={!eligibleEmail.length}><Mail size={16}/>Email all ({eligibleEmail.length})</button>
            </div>
            <p className="manual-note">These actions open one prepared message at a time. Nothing is sent automatically; confirm sending in WhatsApp or your email application.</p>
            {queue && activeQueueBusiness && <section className="outreach-queue">
              <div className="queue-title"><div><span className="eyebrow">{queue.channel === 'whatsapp' ? 'WHATSAPP' : 'EMAIL'} OUTREACH QUEUE</span><h3>Next business to contact</h3></div><button className="close" aria-label="Close queue" onClick={() => setQueue(null)}><X size={18}/></button></div>
              <div className="queue-progress">Business {queue.index + 1} of {queue.items.length}</div>
              <h4>{activeQueueBusiness.name || 'Unnamed business'}</h4>
              <p className="queue-contact">{queue.channel === 'whatsapp' ? activeQueueBusiness.phone : activeQueueBusiness.email}</p>
              {queue.channel === 'whatsapp'
                ? <textarea readOnly value={getDraft(activeQueueBusiness).whatsapp} aria-label="WhatsApp message preview"/>
                : <div className="queue-email"><strong>{getDraft(activeQueueBusiness).subject}</strong><p>{getDraft(activeQueueBusiness).email}</p></div>}
              <div className="queue-controls">
                <a className="whatsapp-button" href={queueUrl(activeQueueBusiness)} target={queue.channel === 'whatsapp' ? '_blank' : undefined} rel={queue.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                  onClick={() => setStatus(queue.channel, activeQueueBusiness, 'opened')}>
                  {queue.channel === 'whatsapp' ? <MessageCircle size={16}/> : <Mail size={16}/>}Open {queue.channel === 'whatsapp' ? 'WhatsApp' : 'Email'} &amp; Next
                </a>
                <button className="secondary-action" onClick={() => { setStatus(queue.channel, activeQueueBusiness, queue.channel === 'whatsapp' ? 'contacted' : 'sent'); }}>Mark {queue.channel === 'whatsapp' ? 'contacted' : 'sent'}</button>
                <button className="secondary-action" onClick={() => setStatus(queue.channel, activeQueueBusiness, 'skipped')}>Skip</button>
                <button className="secondary-action" onClick={advanceQueue} disabled={queue.index >= queue.items.length - 1}>Next business <ChevronRight size={15}/></button>
              </div>
              <p className="manual-note">“Opened” only means the app was opened. Mark contacted/sent only after you confirm it manually.</p>
            </section>}
            <div className="ai-filters">
              <label className="filter-search"><Search size={16}/><input value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Search businesses"/></label>
              <label>Website<select value={websiteFilter} onChange={event => setWebsiteFilter(event.target.value)}><option value="all">Any</option><option value="yes">Website available</option><option value="no">No website</option></select></label>
              <label>Phone<select value={phoneFilter} onChange={event => setPhoneFilter(event.target.value)}><option value="all">Any</option><option value="yes">Available</option><option value="no">Not available</option></select></label>
              <label>Email<select value={emailFilter} onChange={event => setEmailFilter(event.target.value)}><option value="all">Any</option><option value="yes">Available</option><option value="no">Not available</option></select></label>
              <label>Outreach status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">Any status</option><option value="pending">Pending</option><option value="opened">Opened</option><option value="contacted">Contacted / sent</option><option value="skipped">Skipped</option></select></label>
            </div>
            <div className="select-all-row">
              <label><input type="checkbox" checked={allFilteredSelected} onChange={toggleFilteredSelection}/> Select all visible businesses</label>
              <span>{filtered.length} shown · {counts.selected} selected</span>
              <button className="filter-reset" onClick={() => { setFilter('all'); setSearchText(''); setWebsiteFilter('all'); setPhoneFilter('all'); setEmailFilter('all'); setStatusFilter('all'); }}>Clear filters</button>
            </div>
            <div className="ai-business-list">{filtered.map(business => {
              const index = businesses.indexOf(business);
              const key = outreachKey(business, city);
              const draft = getDraft(business, index);
              const waStatus = whatsappStatuses[key] || 'pending';
              const mailStatus = emailStatuses[key] || 'pending';
              return <article className="ai-business-card" key={key}>
                <div className="ai-business-top">
                  <label className="business-select"><input type="checkbox" checked={selectedKeys.has(key)} onChange={() => toggleBusiness(business)} aria-label={`Select ${business.name || 'business'}`}/></label>
                  <div className="avatar">{(business.name || '?').slice(0, 1).toUpperCase()}</div>
                  <div className="business-title"><h3>{business.name || 'Unnamed business'}</h3><div className="tags"><span className={business.website ? 'tag-green' : 'tag-gray'}>{business.website ? 'Website available' : 'No website'}</span><span className={business.phone ? 'tag-green' : 'tag-gray'}>{business.phone ? 'Phone available' : 'No phone'}</span><span className={business.email ? 'tag-green' : 'tag-gray'}>{business.email ? 'Email available' : 'No email'}</span></div></div>
                  <span className="status-pair"><span>WA: {waStatus}</span><span>Email: {mailStatus}</span></span>
                </div>
                <div className="ai-business-details">
                  <Info icon={<Building2/>} value={categoryFor(business, category)}/>
                  <Info icon={<Phone/>} value={business.phone || 'Phone unavailable'}/>
                  <Info icon={<Mail/>} value={business.email || 'Email unavailable'}/>
                  <Info icon={<Globe/>} value={business.website || 'No website'} link={business.website}/>
                  <Info icon={<MapPin/>} value={business.address || city || 'Address unavailable'}/>
                </div>
                <div className="message-preview"><div className="preview-heading"><strong>WhatsApp message preview</strong><button className="text-button" onClick={() => regenerateWhatsApp(business, index)}><RefreshCw size={14}/>Regenerate</button></div><p>{draft.whatsapp}</p></div>
                <div className="ai-card-actions">
                  <button className="draft-btn" onClick={() => openBusiness(business, index)}>Preview &amp; edit message/email</button>
                  <button className="secondary-action" onClick={() => setStatus('whatsapp', business, 'contacted')}>Mark WhatsApp contacted</button>
                  <button className="secondary-action" onClick={() => setStatus('email', business, 'sent')} disabled={!business.email}>Mark email sent</button>
                </div>
              </article>;
            })}</div>
            {filtered.length === 0 && <div className="empty">No businesses match these filters.</div>}
          </section>
        </> : <>
          <section className="list-header"><div><h2>Results <span className="count">{filtered.length}</span></h2><p>Review the details and email drafts for each prospect.</p></div><div className="outreach-actions"><button className="send-all" onClick={() => { if (window.confirm('Send emails using the API for this search? The backend may send to all prospects with email addresses.')) searchBusinesses(true); }} disabled={sending || loading || counts.emails === 0}><Send size={16}/>{sending ? 'Sending…' : 'Send available emails'}</button></div></section>
          <div className="filters"><Filter size={16}/>{[['all', 'All'], ['emails', 'Email found'], ['noWebsite', 'No website'], ['website', 'Website listed']].map(([value, label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label} <span>{value === 'all' ? counts.all : value === 'emails' ? counts.emails : value === 'noWebsite' ? counts.noWebsite : counts.website}</span></button>)}</div>
          <section className="business-list">{filtered.map((business, index) => <article className="business-card" key={business.placeId || index}>
            <div className="card-head"><div className="avatar">{(business.name || '?').slice(0, 1).toUpperCase()}</div><div className="business-title"><h3>{business.name || 'Unnamed business'}</h3><div className="tags"><span className={business.website ? 'tag-green' : 'tag-gray'}>{business.website ? 'Website listed' : 'No website'}</span><span className={business.email ? 'tag-green' : 'tag-gray'}>{business.email ? 'Email found' : 'No email'}</span>{business.emailSent && <span className="tag-blue">Sent</span>}</div></div><button className="details-btn" onClick={() => openBusiness(business, index)}>Details</button></div>
            <div className="details-grid"><Info icon={<MapPin/>} value={business.address || 'Address unavailable'}/><Info icon={<Phone/>} value={business.phone || 'Phone unavailable'}/><Info icon={<Globe/>} value={business.website || 'No website'} link={business.website}/><Info icon={<Mail/>} value={business.email || 'Email unavailable'}/></div>
            <div className="card-footer"><a href={business.googleMapsUrl} target="_blank" rel="noreferrer">Open Maps <ExternalLink size={14}/></a><div className="card-actions">
              {normalizeWhatsAppPhone(business.phone, city, business.address) && <a className="whatsapp-button" href={`https://wa.me/${normalizeWhatsAppPhone(business.phone, city, business.address)}?text=${encodeURIComponent(getDraft(business, index).whatsapp)}`} target="_blank" rel="noopener noreferrer" onClick={() => setStatus('whatsapp', business, 'opened')}><MessageCircle size={15}/>WhatsApp</a>}
              <button className="draft-btn" onClick={() => openBusiness(business, index)}>View outreach draft <Mail size={15}/></button>
            </div></div>
          </article>)}</section>
          {filtered.length === 0 && <div className="empty">No businesses match this filter.</div>}
        </>}
      </>}
      {!data && !loading && <div className="empty-state"><div className="empty-icon"><Search size={25}/></div><h2>Search for your next client</h2><p>Enter a city and business category to load prospect details from your API.</p></div>}
    </main>
    {selectedBusiness && <div className="modal-backdrop" onClick={() => setSelectedBusiness(null)}><div className="modal outreach-modal" onClick={event => event.stopPropagation()}>
      <div className="modal-header"><div><h2>{selectedBusiness.name || 'Business outreach'}</h2><p>Review and edit personalized outreach drafts</p></div><button className="close" onClick={() => { saveModalDrafts(); setSelectedBusiness(null); }}><X/></button></div>
      <div className="modal-body">
        <dl><dt>Address</dt><dd>{selectedBusiness.address || '—'}</dd><dt>Phone</dt><dd>{selectedBusiness.phone || '—'}</dd><dt>Website</dt><dd>{selectedBusiness.website || '—'}</dd><dt>Email</dt><dd>{selectedBusiness.email || '—'}</dd><dt>Website details</dt><dd>{selectedBusiness.websiteAnalysis?.title || selectedBusiness.websiteAnalysis?.reason || 'Not available'}</dd></dl>
        <div className="draft">
          <div className="preview-heading"><h3>WhatsApp message</h3><button className="text-button" onClick={() => regenerateWhatsApp(selectedBusiness, businesses.indexOf(selectedBusiness))}><RefreshCw size={14}/>Regenerate</button></div>
          <label className="draft-field">Edit message<textarea value={modalWhatsAppDraft} onChange={event => setModalWhatsAppDraft(event.target.value)} rows={6}/></label>
          {!normalizeWhatsAppPhone(selectedBusiness.phone, city, selectedBusiness.address) && <p className="muted">A safely formatted international phone number is not available, so WhatsApp cannot be opened for this business.</p>}
        </div>
        <div className="draft">
          <div className="preview-heading"><h3>Email</h3><button className="text-button" onClick={() => regenerateEmail(selectedBusiness, businesses.indexOf(selectedBusiness))}><RefreshCw size={14}/>Regenerate email</button></div>
          <label className="draft-field">Subject<input value={modalEmailSubject} onChange={event => setModalEmailSubject(event.target.value)}/></label>
          <label className="draft-field">Email draft<textarea value={modalEmailText} onChange={event => setModalEmailText(event.target.value)} rows={9}/></label>
          <div className="draft-actions">
            <button className="primary" onClick={() => { saveModalDrafts(); navigator.clipboard.writeText(`Subject: ${modalEmailSubject}\n\n${modalEmailText}`); }}><Mail size={16}/>Copy email draft</button>
            <button className="primary send-email-btn" onClick={sendBusinessEmail} disabled={sendingEmail || !selectedBusiness.email || !modalEmailSubject.trim() || !modalEmailText.trim()}><Send size={16}/>{sendingEmail ? 'Sending…' : 'Send email using API'}</button>
          </div>
          {emailResult && <p role="status" className={`email-result ${emailResult.success ? 'success' : 'failure'}`}>{emailResult.message}</p>}
          {selectedBusiness.email && <a className="mailto-link" href={`mailto:${encodeURIComponent(selectedBusiness.email)}?${new URLSearchParams({ subject: modalEmailSubject, body: modalEmailText })}`} onClick={() => setStatus('email', selectedBusiness, 'opened')}><Mail size={15}/>Open draft in email app</a>}
        </div>
        {selectedBusiness.googleMapsUrl && <a className="map-link" href={selectedBusiness.googleMapsUrl} target="_blank" rel="noreferrer">Open Google Maps <ExternalLink size={15}/></a>}
      </div>
    </div></div>}
    {/* <footer>LeadFinder · Connected to <code>localhost:8001</code></footer> */}
  </div>;
}

function Stat({ title, value, icon }) {
  return <div className="stat-card"><div className="stat-icon">{icon}</div><div><p>{title}</p><strong>{value}</strong></div></div>;
}

function Info({ icon, value, link }) {
  return <div className="info">{icon}<span>{link ? <a href={link} target="_blank" rel="noreferrer">{value}</a> : value}</span></div>;
}

createRoot(document.getElementById('root')).render(<App/>);
