import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Search, MapPin, Phone, Globe, Mail, ExternalLink, Send, Filter, Loader2, Building2, X, MessageCircle } from 'lucide-react';
import './style.css';

const API = 'https://leadfinderbackendgenretor.vercel.app/api/find-businesses';
const SEND_EMAIL_API = 'https://leadfinderbackendgenretor.vercel.app/api/send-email';
const WHATSAPP_STORAGE_KEY = 'leadfinder.whatsappOutreach';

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
    else if (!(digits.length === 12 && digits.startsWith('91')) && !explicitlyInternational) {
      return '';
    }
  } else if (!explicitlyInternational && !indianCountryCodePresent) {
    return '';
  }

  return digits.length >= 7 && digits.length <= 15 ? digits : '';
}

function whatsappMessage(business, category, city) {
  const name = business.name || 'there';
  if (!business.website) {
    return `Hi ${name}! I came across your ${category || 'business'} in ${city || 'your area'}. I help local businesses create professional websites to showcase their services and attract more customers. You can see my work at https://www.ankitdeveloper.in/. I would love to share a website idea for your business. Would you be interested?`;
  }
  return `Hi ${name}! I came across your website for your ${category || 'business'} in ${city || 'your area'} and wanted to connect. I help businesses improve their online presence with modern, mobile-friendly websites. You can see my work at https://www.ankitdeveloper.in/. I would love to share a few ideas that could help your business. Would you be interested?`;
}

function outreachKey(business, city) {
  if (business.placeId) return `place:${business.placeId}`;
  const phone = normalizeWhatsAppPhone(business.phone, city, business.address) || String(business.phone || '').replace(/\D/g, '');
  return `business:${business.name || 'unknown'}:${phone}`;
}

function whatsappUrl(business, category, city) {
  const phone = normalizeWhatsAppPhone(business.phone, city, business.address);
  if (!phone) return '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(whatsappMessage(business, category, city))}`;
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
  const [selected, setSelected] = useState(null);
  const [draftSubject, setDraftSubject] = useState('');
  const [draftText, setDraftText] = useState('');
  const [whatsappStatuses, setWhatsappStatuses] = useState(() => {
    try {
      const saved = window.localStorage.getItem(WHATSAPP_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      console.error('Could not load WhatsApp outreach statuses:', e);
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(WHATSAPP_STORAGE_KEY, JSON.stringify(whatsappStatuses));
    } catch (e) {
      console.error('Could not save WhatsApp outreach statuses:', e);
    }
  }, [whatsappStatuses]);

  function markWhatsAppOpened(business) {
    const key = outreachKey(business, city);
    setWhatsappStatuses(current => ({ ...current, [key]: 'opened' }));
  }

  function openBusiness(business) {
    setSelected(business);
    setDraftSubject(business.emailDraft?.subject || '');
    setDraftText(business.emailDraft?.text || business.emailDraft?.html || '');
    setEmailResult(null);
  }

  async function sendBusinessEmail() {
    setSendingEmail(true);
    setEmailResult(null);
    try {
      const response = await fetch(SEND_EMAIL_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: selected.email, subject: draftSubject, textContent: draftText })
      });
      const result = await response.json();
      if (!response.ok || result.success === false) {
        throw new Error(result.error || result.message || `API returned ${response.status}`);
      }

      setEmailResult({ success: true, message: 'Email sent successfully.' });
      setSelected(current => current ? { ...current, emailSent: true } : current);
      setData(current => current ? {
        ...current,
        businesses: current.businesses?.map(business =>
          (selected.placeId
            ? business.placeId === selected.placeId
            : business.name === selected.name) ? { ...business, emailSent: true } : business
        )
      } : current);
    } catch (e) {
      setEmailResult({ success: false, message: `${e.message}. Check that the email API is running and configured.` });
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
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city, category, maxResults: Number(maxResults), sendEmails: isSend })
      });
      const result = await response.json();
      if (!response.ok || result.success === false) throw new Error(result.message || result.error || `API returned ${response.status}`);
      setData(result);
      setSelected(null);
    } catch (e) {
      setError(`${e.message}. Check that your backend is running on localhost:8001 and CORS permits this Vite origin.`);
    } finally { setLoading(false); setSending(false); }
  }

  const businesses = data?.businesses || [];
  const filtered = useMemo(() => businesses.filter(b => {
    if (filter === 'emails') return !!b.email;
    if (filter === 'noWebsite') return b.websiteStatus === 'no_website' || !b.website;
    if (filter === 'website') return !!b.website;
    return true;
  }), [businesses, filter]);
  const counts = { all: businesses.length, emails: businesses.filter(b => b.email).length, noWebsite: businesses.filter(b => !b.website).length, website: businesses.filter(b => !!b.website).length };
  const eligibleWhatsAppBusinesses = filtered.filter(business => whatsappUrl(business, category, city));
  const nextWhatsAppBusiness = eligibleWhatsAppBusinesses.find(business =>
    whatsappStatuses[outreachKey(business, city)] !== 'opened'
  );
  const nextWhatsAppLabel = nextWhatsAppBusiness
    ? 'Open next WhatsApp chat'
    : eligibleWhatsAppBusinesses.length ? 'All WhatsApp leads opened' : 'No eligible WhatsApp leads';

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Building2 size={20}/></span><div><b>LeadFinder</b><small>Business outreach workspace</small></div></div><span className="api-pill"><span className="dot"/> Local API</span></header>
    <main>
      <section className="hero"><div><p className="eyebrow">PROSPECTING WORKSPACE</p><h1>Find local businesses.</h1><p className="subtitle">Discover prospects, review their online presence, and prepare outreach.</p></div></section>
      <section className="search-panel"><form onSubmit={e=>{e.preventDefault();searchBusinesses(false)}} className="search-form">
        <label>City<input value={city} onChange={e=>setCity(e.target.value)} placeholder="e.g. Vapi" required/></label>
        <label>Business category<input value={category} onChange={e=>setCategory(e.target.value)} placeholder="e.g. phone repair shop" required/></label>
        <label className="max-label">Results<input type="number" min="1" max="100" value={maxResults} onChange={e=>setMaxResults(e.target.value)} required/></label>
        <button className="primary search-btn" disabled={loading||sending}><Search size={17}/>{loading?<><Loader2 className="spin"/> Searching</>: 'Find businesses'}</button>
      </form></section>
      {error && <div className="error"><X size={18}/>{error}</div>}
      {data && <>
        <section className="stats"><Stat title="Businesses found" value={data.totalFound ?? businesses.length} icon={<Building2/>}/><Stat title="Emails available" value={data.emailsFound ?? counts.emails} icon={<Mail/>}/><Stat title="Without website" value={data.withoutWebsite ?? counts.noWebsite} icon={<Globe/>}/><Stat title="Emails sent" value={data.emailsSent ?? 0} icon={<Send/>}/></section>
        {data.note && <div className="notice">{data.note}</div>}
        <section className="list-header"><div><h2>Results <span className="count">{filtered.length}</span></h2><p>Review the details and email drafts for each prospect.</p></div><div className="outreach-actions"><a className={`whatsapp-button whatsapp-next${nextWhatsAppBusiness?'':' disabled'}`} href={nextWhatsAppBusiness?whatsappUrl(nextWhatsAppBusiness,category,city):undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!nextWhatsAppBusiness} onClick={nextWhatsAppBusiness?()=>markWhatsAppOpened(nextWhatsAppBusiness):e=>e.preventDefault()}><MessageCircle size={16}/>{nextWhatsAppLabel}</a><button className="send-all" onClick={()=>{if(window.confirm('Send emails using the API for this search? The backend may send to all prospects with email addresses.')) searchBusinesses(true)}} disabled={sending||loading||counts.emails===0}><Send size={16}/>{sending?'Sending…':'Send available emails'}</button></div></section>
        <p className="whatsapp-note">WhatsApp opens one chat at a time. Review and send each message yourself; opening a chat does not send it.</p>
        <div className="filters"><Filter size={16}/>{[['all','All'],['emails','Email found'],['noWebsite','No website'],['website','Website listed']].map(([v,l])=><button key={v} className={filter===v?'active':''} onClick={()=>setFilter(v)}>{l} <span>{counts[v]}</span></button>)}</div>
        <section className="business-list">{filtered.map((b,i)=><article className="business-card" key={b.placeId||i}>
          <div className="card-head"><div className="avatar">{(b.name||'?').slice(0,1).toUpperCase()}</div><div className="business-title"><h3>{b.name}</h3><div className="tags"><span className={b.website?'tag-green':'tag-gray'}>{b.website?'Website listed':'No website'}</span><span className={b.email?'tag-green':'tag-gray'}>{b.email?'Email found':'No email'}</span>{b.emailSent&&<span className="tag-blue">Sent</span>}{whatsappStatuses[outreachKey(b,city)]==='opened'&&<span className="tag-blue">WhatsApp opened</span>}</div></div><button className="details-btn" onClick={()=>openBusiness(b)}>Details</button></div>
          <div className="details-grid"><Info icon={<MapPin/>} value={b.address||'Address unavailable'}/><Info icon={<Phone/>} value={b.phone||'Phone unavailable'}/><Info icon={<Globe/>} value={b.website||'No website'} link={b.website}/><Info icon={<Mail/>} value={b.email||'Email unavailable'} /></div>
          <div className="card-footer"><a href={b.googleMapsUrl} target="_blank" rel="noreferrer">Open Maps <ExternalLink size={14}/></a><div className="card-actions">{whatsappUrl(b,category,city)&&<a className="whatsapp-button" href={whatsappUrl(b,category,city)} target="_blank" rel="noopener noreferrer" onClick={()=>markWhatsAppOpened(b)}><MessageCircle size={16}/>{whatsappStatuses[outreachKey(b,city)]==='opened'?'Open WhatsApp again':'WhatsApp'}</a>}{b.emailDraft&&<button className="draft-btn" onClick={()=>openBusiness(b)}>View email draft <Mail size={15}/></button>}</div></div>
        </article>)}</section>
        {filtered.length===0&&<div className="empty">No businesses match this filter.</div>}
      </>}
      {!data && !loading && <div className="empty-state"><div className="empty-icon"><Search size={25}/></div><h2>Search for your next client</h2><p>Enter a city and business category to load prospect details from your API.</p></div>}
    </main>
    {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-header"><div><h2>{selected.name}</h2><p>Business details and outreach draft</p></div><button className="close" onClick={()=>setSelected(null)}><X/></button></div><div className="modal-body"><dl><dt>Address</dt><dd>{selected.address||'—'}</dd><dt>Phone</dt><dd>{selected.phone||'—'}</dd><dt>Website</dt><dd>{selected.website||'—'}</dd><dt>Email</dt><dd>{selected.email||'—'}</dd><dt>Website analysis</dt><dd>{selected.websiteAnalysis?.title||selected.websiteAnalysis?.reason||'Not available'}</dd></dl>{selected.emailDraft?<div className="draft"><label className="draft-field">Subject<input value={draftSubject} onChange={e=>setDraftSubject(e.target.value)} /></label><label className="draft-field">Email draft<textarea value={draftText} onChange={e=>setDraftText(e.target.value)} rows={12} /></label><div className="draft-actions" style={{display:'flex',gap:10,flexWrap:'wrap'}}><button className="primary" onClick={()=>navigator.clipboard.writeText(`Subject: ${draftSubject}\n\n${draftText}`)}><Mail size={16}/>Copy email draft</button><button className="primary send-email-btn" onClick={sendBusinessEmail} disabled={sendingEmail||!selected.email||!draftSubject.trim()||!draftText.trim()}><Send size={16}/>{sendingEmail?'Sending…':'Send email'}</button></div>{emailResult&&<p role="status" className={`email-result ${emailResult.success?'success':'failure'}`}>{emailResult.message}</p>}</div>:<p className="muted">No email draft available for this business.</p>}<a className="map-link" href={selected.googleMapsUrl} target="_blank" rel="noreferrer">Open Google Maps <ExternalLink size={15}/></a></div></div></div>}
    <footer>LeadFinder · Connected to <code>localhost:8001</code></footer>
  </div>;
}
function Stat({title,value,icon}){return <div className="stat-card"><div className="stat-icon">{icon}</div><div><p>{title}</p><strong>{value}</strong></div></div>}
function Info({icon,value,link}){return <div className="info">{icon}<span>{link?<a href={link} target="_blank" rel="noreferrer">{value}</a>:value}</span></div>}
createRoot(document.getElementById('root')).render(<App/>);
