// Explicit, opt-in product telemetry. Never send prompt contents or free-form search text.
const token = import.meta.env.PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = import.meta.env.PUBLIC_POSTHOG_HOST;
const choiceKey = 'sshub-analytics-consent-v1';
const events = new Set([
  '$pageview',
  'category_viewed',
  'style_viewed',
  'prompt_copied',
  'search_performed',
  'search_no_results',
  'favorite_added',
  'tutorial_viewed',
  'custom_service_viewed',
  'custom_service_clicked',
  'form_link_clicked',
]);
let client;
let choice;
let starting;
let offerObserver;

const eventFields = [
  'style_id',
  'category',
  'surface',
  'result_count',
  'query_length',
  'style_count',
];
const sdkFields = [
  'token', // Public ingestion key required by PostHog's before_send contract.
  'distinct_id',
  '$session_id',
  '$insert_id',
  '$lib',
  '$lib_version',
  '$process_person_profile',
  '$is_identified',
];

function getChoice() {
  try {
    return localStorage.getItem(choiceKey);
  } catch {
    return null;
  }
}

function saveChoice(value) {
  choice = value;
  try {
    localStorage.setItem(choiceKey, value);
  } catch {
    // The choice remains effective for this page when storage is unavailable.
  }
}

function pageProperties() {
  const url = new URL(window.location.href);
  const path = url.pathname;
  let referrer = '';
  try {
    referrer = document.referrer ? new URL(document.referrer).hostname : '';
  } catch {
    // Do not collect malformed referrers or their contents.
  }
  return {
    $current_url: url.origin + path,
    $pathname: path,
    $referring_domain: referrer,
    language: ['en', 'es', 'pt'].includes(document.documentElement.lang)
      ? document.documentElement.lang
      : 'en',
  };
}

function sanitizeEvent(event) {
  if (!event || choice !== 'accepted' || !events.has(event.event)) return null;
  const data = event.properties ?? {};
  const properties = { ...pageProperties(), $geoip_disable: true };
  for (const key of [...sdkFields, ...eventFields]) {
    if (data[key] !== undefined) properties[key] = data[key];
  }
  return { ...event, properties };
}

export function track(event, properties = {}, immediate = false) {
  if (!client || choice !== 'accepted' || !events.has(event)) return;
  try {
    client.capture(
      event,
      properties,
      immediate ? { send_instantly: true, transport: 'sendBeacon' } : undefined,
    );
  } catch {
    // Analytics must never break the product.
  }
}

function trackPage() {
  track('$pageview');
  const category = document.getElementById('app')?.dataset.category;
  if (category && category !== 'all') track('category_viewed', { category });
  const style = document.getElementById('style-page')?.dataset.styleId;
  if (style) track('style_viewed', { style_id: style });
  if (location.pathname.replace(/\/$/, '') === '/how-to') track('tutorial_viewed');

  const offer = document.querySelector('.style-feedback');
  if (offer && 'IntersectionObserver' in window) {
    let seen = false;
    offerObserver = new IntersectionObserver(
      (entries) => {
        if (!seen && entries.some((entry) => entry.isIntersecting)) {
          seen = true;
          track('custom_service_viewed', { surface: 'business_category' });
          offerObserver?.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    offerObserver.observe(offer);
  }
}

async function start() {
  if (client || starting || choice !== 'accepted' || navigator.globalPrivacyControl) return;
  starting = true;
  try {
    const { default: posthog } = await import('posthog-js');
    if (choice !== 'accepted') return;
    posthog.init(token, {
      api_host: host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      capture_performance: false,
      capture_exceptions: false,
      advanced_disable_flags: true,
      person_profiles: 'never',
      persistence: 'localStorage',
      respect_dnt: true,
      save_referrer: false,
      save_campaign_params: false,
      before_send: sanitizeEvent,
    });
    client = posthog;
    client.opt_in_capturing({ captureEventName: false });
    trackPage();
  } catch {
    // The SDK may be blocked or unavailable. Keep the site functional.
  } finally {
    starting = false;
  }
}

function syncPanel(panel) {
  panel.hidden = Boolean(choice);
}

export function initAnalytics() {
  if (!token || !host) return;
  const panel = document.getElementById('analytics-choice');
  const settings = document.getElementById('analytics-settings');
  if (!panel || !settings) return;
  choice = getChoice();
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') choice = 'declined';
  settings.hidden = false;
  syncPanel(panel);
  settings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) panel.querySelector('button')?.focus();
  });
  panel.querySelector('[data-analytics-choice="accepted"]')?.addEventListener('click', () => {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') {
      saveChoice('declined');
      syncPanel(panel);
      return;
    }
    const alreadyAccepted = choice === 'accepted';
    saveChoice('accepted');
    syncPanel(panel);
    if (alreadyAccepted && client) return;
    if (client) {
      client.opt_in_capturing({ captureEventName: false });
      trackPage();
    } else void start();
  });
  panel.querySelector('[data-analytics-choice="declined"]')?.addEventListener('click', () => {
    saveChoice('declined');
    offerObserver?.disconnect();
    client?.opt_out_capturing();
    syncPanel(panel);
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[data-analytics-event]');
    if (link) track(link.dataset.analyticsEvent, { surface: link.dataset.analyticsSurface }, true);
  });
  if (choice === 'accepted') void start();
}
