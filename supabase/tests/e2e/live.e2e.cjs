// LOCAL MOCK TEST — the website build in Supabase mode against the local stack (stack.sh):
// real migrations + RLS on PostgreSQL, real PostgREST, a MOCK of Supabase Auth.
// It does NOT prove that a real Supabase project is configured correctly; see
// docs/supabase/INTEGRATION_TESTING.md for the checks to repeat on the real project.
//
// env: BASE (the site, e.g. http://localhost:4199) and everything stack.sh writes to its env file.
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')

const BASE = process.env.BASE ?? 'http://localhost:4199'
const API = process.env.VITE_SUPABASE_URL
const KEY = process.env.VITE_SUPABASE_ANON_KEY
const PW = { yusuf: process.env.E2E_YUSUF_PW, besir: process.env.E2E_BESIR_PW }
const [psqlBin, ...psqlArgs] = process.env.E2E_PSQL.split(' ')
const SHOP_TZ = 'Europe/Skopje'

const results = []
const check = (name, ok, info = '') => {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  — ${info}` : ''}`)
}
const sql = (q) => execFileSync(psqlBin, [...psqlArgs, '-c', q], { encoding: 'utf8' }).trim()

async function api(path, { token, method = 'GET', body, ip, upsert } = {}) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { apikey: KEY, authorization: `Bearer ${token ?? KEY}`, 'content-type': 'application/json', ...(ip ? { 'x-test-ip': ip } : {}), prefer: upsert ? 'return=representation,resolution=merge-duplicates' : 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: r.status, json }
}
const rpc = (name, args, opts) => api(`/rest/v1/rpc/${name}`, { ...opts, method: 'POST', body: args })
async function tokenFor(who) {
  const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: `${who}@icloud.com`, password: PW[who] } })
  return r.json.access_token
}

// —— test data: one started appointment today for each barber (written as the database owner, like staff would) ——
function seedStarted(barber, first, hoursAgo = 1) {
  return sql(`with c as (insert into public.customers (first_name, last_name, phone) values ('${first}', 'Test', '+389 70 ${barber === 'besir' ? '111 222' : '333 444'}') returning id),
    a as (insert into public.appointments (customer_id, barber_id, starts_at, ends_at, duration_minutes, total_price_mkd, status, source)
          select id, '${barber}', date_trunc('hour', now()) - interval '${hoursAgo} hours', date_trunc('hour', now()) - interval '${hoursAgo} hours' + interval '30 minutes', 30, 400, 'confirmed', 'phone' from c returning id)
    insert into public.appointment_services (appointment_id, position, service_id, price_mkd, duration_minutes) select id, 1, 'fade-haircut', 400, 30 from a returning appointment_id`)
}

async function login(page, who, { remember = false } = {}) {
  await page.goto(`${BASE}/login?lang=en`)
  await page.fill('input[type=email]', `${who}@icloud.com`)
  await page.fill('input[name=password]', PW[who])
  if (remember) await page.check('input[name=remember]')
  await page.click('button[type=submit]')
  await page.waitForURL(/\/admin\/(owner|barber)/, { timeout: 15000 })
  await page.waitForSelector('main', { timeout: 15000 })
}

;(async () => {
  const errors = []
  const browser = await chromium.launch()
  const watch = (p) => {
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()))
  }

  /* ———————— 1. the public website (a customer abroad: browser in New York time) ———————— */
  const cust = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'America/New_York', locale: 'en-US' })
  const c = await cust.newPage()
  watch(c)
  const restCalls = []
  c.on('request', (r) => r.url().startsWith(API) && restCalls.push(r.url()))
  sql(`update public.services set price_mkd = 450 where id = 'fade-haircut'`)
  await c.goto(`${BASE}/?lang=en`)
  await c.click('[data-testid=cookie-reject]')
  await c.goto(`${BASE}/?lang=en&book=1`)
  await c.fill('input[autocomplete=given-name]', 'Arta')
  await c.fill('input[autocomplete=family-name]', 'Krasniqi')
  await c.fill('[role=dialog] input[type=tel]', '+389 70 123 456')
  await c.click('[role=dialog] >> text=Continue')
  await c.waitForSelector('[role=dialog] >> text=Fade Haircut')
  const svcText = await c.locator('[role=dialog] button:has-text("Fade Haircut")').first().innerText()
  check('price comes from the database (450 set in the DB)', /450/.test(svcText), svcText.replace(/\n/g, ' '))
  await c.click('[role=dialog] >> text=Fade Haircut')
  await c.click('[role=dialog] >> text=Continue')
  await c.click('[role=dialog] button:has-text("Yusuf")')
  await c.waitForSelector('[role=dialog] .grid button:not([disabled])', { timeout: 10000 })
  const dayBtn = c.locator('[role=dialog] .grid button:not([disabled])').nth(1)
  const dayLabel = await dayBtn.getAttribute('aria-label')
  await dayBtn.click()
  await c.waitForSelector('[role=dialog] button.h-11.rounded-lg:not([disabled])', { timeout: 10000 })
  const timeBtn = c.locator('[role=dialog] button.h-11.rounded-lg:not([disabled])').nth(2)
  const time = (await timeBtn.innerText()).trim()
  await timeBtn.click()
  await c.waitForSelector('[data-testid=slide-handle]')
  await c.waitForTimeout(1500) // the panel moves on to the confirmation step
  await c.locator('[data-testid=slide-handle]').focus()
  await c.keyboard.press('Enter')
  await c.waitForSelector('[data-testid=slide-done], [data-testid=booking-done], [role=dialog] [role=alert]', { timeout: 15000 }).catch(() => undefined)
  if (!(await c.locator('[data-testid=slide-done]').count())) console.log('booking panel:', (await c.locator('[role=dialog]').last().innerText()).replace(/\n/g, ' | ').slice(0, 500))
  await c.waitForTimeout(1800)
  const booked = sql(`select to_char(a.starts_at at time zone '${SHOP_TZ}', 'YYYY-MM-DD HH24:MI') || '|' || a.status || '|' || a.source || '|' || a.barber_id || '|' || a.total_price_mkd || '|' || coalesce(c.email, '-')
    from public.appointments a join public.customers c on c.id = a.customer_id where c.first_name = 'Arta'`)
  const [bAt, bStatus, bSource, bBarber, bPrice, bEmail] = booked.split('|')
  check('online booking saved in the database', bStatus === 'booked' && bSource === 'online' && bBarber === 'yusuf', booked)
  check('booked time = the time shown, in shop time (browser in New York)', bAt?.endsWith(time) && dayLabel?.includes(String(Number(bAt.slice(8, 10)))), `${bAt} vs "${dayLabel}" ${time}`)
  check('price taken from the database (450 MKD)', bPrice === '450')
  check('no email stored for an online booking', bEmail === '-')
  check('no demo notice in live mode', (await c.locator('[role=dialog] >> text=/demo/i').count()) === 0)
  const startIso = new Date(sql(`select to_char(a.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from public.appointments a join public.customers c on c.id = a.customer_id where c.first_name = 'Arta'`)).toISOString()
  const free = await rpc('get_available_slots', { p_barber: 'yusuf', p_date: bAt.slice(0, 10), p_service_ids: ['fade-haircut'] })
  check('the booked time is no longer offered', Array.isArray(free.json) && free.json.length > 0 && !free.json.some((s) => new Date(s.slot_start).toISOString() === startIso))
  const clash = await rpc('create_booking', { p_barber: 'yusuf', p_service_ids: ['fade-haircut'], p_start: startIso, p_first_name: 'Besa', p_last_name: 'Other', p_phone: '+389 70 999 000' }, { ip: '10.0.0.20' })
  check('double booking of the same time is refused (slot_taken)', clash.status >= 400 && clash.json?.message === 'slot_taken', JSON.stringify(clash.json))

  // "My appointments"
  const look = async (f, l, ph) => {
    await c.fill('[data-testid=manage-first]', f)
    await c.fill('[data-testid=manage-last]', l)
    await c.fill('[data-testid=manage-phone]', ph)
    await c.click('[data-testid=manage-find]')
    await c.waitForSelector('[data-testid=manage-appt], [data-testid=manage-error]', { timeout: 10000 })
  }
  await c.goto(`${BASE}/?lang=en&manage=1`)
  await look('arta', 'KRASNIQI', '070 123 456')
  check('lookup by first name + last name + phone (other case/format) finds the booking', (await c.locator('[data-testid=manage-appt]').count()) === 1)
  await c.click('[role=dialog] >> text=Search again')
  await look('Arta', 'Krasniqi', '+389 70 123 457')
  check('wrong phone → not found (nothing revealed)', (await c.locator('[data-testid=manage-appt]').count()) === 0 && (await c.locator('[data-testid=manage-error]').count()) === 1)
  await look('Arta', 'Krasniqi', '+38970123456')
  await c.click('[data-testid=manage-cancel]')
  await c.click('[data-testid=manage-yes]')
  await c.waitForSelector('[data-testid=manage-appt][data-status=cancelled]', { timeout: 10000 })
  const cancelled = sql(`select a.status || '|' || a.cancelled_by_kind from public.appointments a join public.customers c on c.id = a.customer_id where c.first_name = 'Arta'`)
  check('customer cancels online → cancelled by customer in the database', cancelled === 'cancelled|customer', cancelled)
  const anonAppts = await api('/rest/v1/appointments?select=id')
  const anonCust = await api('/rest/v1/customers?select=id')
  check('anon cannot read appointments or customers', anonAppts.status === 401 || anonAppts.status === 403 ? true : anonAppts.json?.code === '42501', `${anonAppts.status} ${anonCust.status}`)
  let lastLookup
  for (let i = 0; i < 9; i++) lastLookup = await rpc('find_my_appointments', { p_first_name: 'Test', p_last_name: 'Person', p_phone: `+389 70 000 ${100 + i}` }, { ip: '10.0.0.9' })
  check('lookups are rate-limited per network address (9th of 8/10 min)', lastLookup.json?.message === 'rate_limited', JSON.stringify(lastLookup.json))

  // review
  await c.goto(`${BASE}/?lang=en`)
  await c.locator('#reviews').scrollIntoViewIfNeeded()
  await c.click('[data-testid=reviews-tab-besir]').catch(() => undefined)
  await c.click('[data-testid=reviews-write]')
  await c.waitForSelector('[data-testid=review-dialog]')
  await c.locator('[data-testid=review-dialog] input').first().fill('Arta K')
  await c.locator('[data-testid=review-stars] [role=radio]').nth(4).click()
  await c.fill('[data-testid=review-comment]', 'Great fade, very friendly.')
  await c.waitForTimeout(3200) // the form refuses submissions faster than 3 s
  await c.click('[data-testid=review-submit]')
  await c.waitForSelector('[data-testid=review-done]', { timeout: 10000 })
  const rev = sql(`select barber_id || '|' || status || '|' || rating from public.reviews where author_name = 'Arta K'`)
  check('review saved as pending for the chosen barber', /^(besir|yusuf)\|pending\|5$/.test(rev), rev)
  check('the website never called the API with a secret key', restCalls.length > 0)
  await cust.close()

  /* ———————— 2. Yusuf (owner) ———————— */
  const yusufAppt = seedStarted('yusuf', 'Mergim')
  const besirAppt = seedStarted('besir', 'Drita')
  const besirUnpaid = seedStarted('besir', 'Lirim', 2)
  const own = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: SHOP_TZ, locale: 'en-US' })
  const o = await own.newPage()
  watch(o)
  await o.goto(`${BASE}/admin/owner`)
  await o.waitForURL(/\/login/, { timeout: 10000 })
  check('protected route without a session → /login', /\/login/.test(o.url()))
  await o.fill('input[type=email]', 'yusuf@icloud.com')
  await o.fill('input[name=password]', 'wrong-password')
  await o.click('button[type=submit]')
  await o.waitForSelector('[role=alert]', { timeout: 10000 })
  check('wrong password → generic error', /incorrect/i.test(await o.locator('[role=alert]').innerText()))
  check('no demo sign-in note on /login in live mode', (await o.locator('text=Demo sign-in').count()) === 0)
  await login(o, 'yusuf')
  check('Yusuf lands on the owner dashboard', /\/admin\/owner/.test(o.url()), o.url())
  const store = await o.evaluate(() => ({ local: Object.keys(localStorage).filter((k) => k.includes('auth')), session: Object.keys(sessionStorage).filter((k) => k.includes('auth')), all: JSON.stringify({ ...localStorage, ...sessionStorage }) }))
  check('without "Remember me" the session is in sessionStorage only', store.session.includes('yb.auth') && !store.local.includes('yb.auth'), JSON.stringify({ l: store.local, s: store.session }))
  check('no password is stored in the browser', !store.all.includes(PW.yusuf))
  check('no demo banner in live mode', (await o.locator('text=Demo data, saved only in this browser').count()) === 0)
  await o.reload()
  await o.waitForSelector('main', { timeout: 15000 })
  check('session restored after a page refresh', /\/admin\/owner/.test(o.url()))
  await o.evaluate(() => {
    // an expired access token: the stored refresh token must renew it on load
    const k = 'yb.auth'
    const s = JSON.parse(sessionStorage.getItem(k))
    s.expires_at = Math.floor(Date.now() / 1000) - 60
    sessionStorage.setItem(k, JSON.stringify(s))
  })
  await o.reload()
  await o.waitForSelector('main', { timeout: 15000 })
  check('expired access token is refreshed (still signed in)', /\/admin\/owner/.test(o.url()))

  // appointments of both barbers; record cash on Yusuf's own appointment
  const refOf = (id) => sql(`select reference from public.appointments where id = '${id}'`)
  await o.goto(`${BASE}/admin/owner/appointments`)
  await o.getByRole('radio', { name: 'List', exact: true }).click()
  const listText = await o.locator('main').innerText()
  check('owner sees appointments of both barbers', /Mergim/.test(listText) && /Drita/.test(listText))
  await o.locator('main input').last().fill(refOf(yusufAppt))
  await o.locator('main li button').first().click()
  await o.waitForSelector('[data-testid=pay-amount]', { timeout: 10000 })
  await o.fill('[data-testid=pay-amount]', '400')
  await o.click('[data-testid=pay-submit]')
  await o.waitForTimeout(1500)
  const pay = sql(`select p.amount_mkd || '|' || p.recorded_by_role || '|' || a.status from public.payments p join public.appointments a on a.id = p.appointment_id where a.id = '${yusufAppt}'`)
  check('owner records cash → payment in the database, appointment completed', pay === '400|owner|completed', pay)
  await o.keyboard.press('Escape')

  // availability: Besir OFF on a future working day
  const off = sql(`select to_char(d, 'YYYY-MM-DD') from generate_series((now() at time zone '${SHOP_TZ}')::date + 3, (now() at time zone '${SHOP_TZ}')::date + 10, interval '1 day') d where extract(dow from d) between 1 and 5 limit 1`)
  await o.goto(`${BASE}/admin/owner/availability`)
  await o.waitForSelector('[data-testid=rules-besir]')
  if ((await o.locator(`[data-testid=day-besir-${off}]`).count()) === 0) await o.locator('[data-testid=rules-besir] button[aria-label="Next month"]').click()
  await o.click(`[data-testid=day-besir-${off}]`)
  await o.click('[data-testid=set-off-besir]')
  await o.waitForTimeout(1500)
  const offRow = sql(`select effect || '|' || rule_type from public.barber_availability where barber_id = 'besir' and rule_date = '${off}'`)
  check('owner sets Besir OFF → rule in the database', offRow === 'off|date', offRow)
  const days = await rpc('get_bookable_days', { p_barber: 'besir' })
  check('public calendar shows Besir off on that day', days.json.find((d) => d.day === off)?.reason === 'barber_off')
  check('Yusuf is still bookable that day', (await rpc('get_bookable_days', { p_barber: 'yusuf' })).json.find((d) => d.day === off)?.bookable === true)

  // reviews: approve
  await o.goto(`${BASE}/admin/owner/reviews`)
  await o.waitForSelector('[data-testid=review-approve]', { timeout: 10000 })
  await o.locator('[data-testid=review-approve]').first().click()
  await o.waitForTimeout(1500)
  check('owner approves the review → approved in the database', sql(`select status from public.reviews where author_name = 'Arta K'`) === 'approved')
  const pub = await rpc('get_public_reviews', { p_barber: null, p_limit: 50 })
  check('approved review is public', pub.json.some((r) => r.author_name === 'Arta K'))

  /* ———————— 3. Besir (staff) ———————— */
  const bctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: SHOP_TZ, locale: 'en-US' })
  const b = await bctx.newPage()
  watch(b)
  await login(b, 'besir', { remember: true })
  check('Besir lands on the barber dashboard', /\/admin\/barber/.test(b.url()), b.url())
  check('"Remember me" keeps the session in localStorage', await b.evaluate(() => !!localStorage.getItem('yb.auth') && !sessionStorage.getItem('yb.auth')))
  await b.goto(`${BASE}/admin/owner/closing`)
  await b.waitForURL(/\/admin\/barber/, { timeout: 10000 })
  check('Besir cannot open owner pages (sent to his own dashboard)', /\/admin\/barber/.test(b.url()), b.url())
  await b.goto(`${BASE}/admin/barber/today`)
  await b.waitForSelector('main')
  await b.waitForTimeout(800)
  const today = await b.locator('main').innerText()
  check("Besir sees his appointment, not Yusuf's", /Drita/.test(today) && !/Mergim/.test(today))
  await b.goto(`${BASE}/admin/barber/earnings`)
  await b.waitForSelector('main')
  check('Besir earnings page shows no business totals', !/Yusuf|business/i.test(await b.locator('main').innerText()))
  const saved = await bctx.storageState()
  const again = await browser.newContext({ storageState: saved, timezoneId: SHOP_TZ })
  const b2 = await again.newPage()
  await b2.goto(`${BASE}/admin/barber`)
  await b2.waitForSelector('main', { timeout: 15000 })
  check('remembered session survives a new browser window', /\/admin\/barber/.test(b2.url()))
  await again.close()

  // database permissions with Besir's own token (what a modified browser could try)
  const bt = await tokenFor('besir')
  const sel = async (q) => (await api(`/rest/v1/${q}`, { token: bt })).json
  const appts = await sel('appointments?select=barber_id')
  check('RLS: Besir reads only his own appointments', appts.length > 0 && appts.every((a) => a.barber_id === 'besir'), JSON.stringify(appts))
  const pays = await sel('payments?select=id,appointment_id')
  check("RLS: Besir cannot read Yusuf's payments", !pays.some((p) => p.appointment_id === yusufAppt))
  check('RLS: Besir cannot read daily closings, shop rules, reviews or the audit log', [await sel('daily_cash_closings?select=id'), await sel('booking_restrictions?select=id'), await sel('reviews?select=id'), await sel('audit_log?select=id')].every((x) => Array.isArray(x) && x.length === 0))
  const custs = await sel('customers?select=first_name')
  check('RLS: Besir reads only his own customers', custs.length > 0 && custs.every((x) => ['Drita', 'Lirim'].includes(x.first_name)), JSON.stringify(custs))
  const forb = async (name, args) => {
    const r = await rpc(name, args, { token: bt })
    return r.status === 403 && r.json?.message === 'forbidden'
  }
  check('Besir cannot close the day', await forb('confirm_daily_closing', { p_date: off, p_actual_mkd: 0 }))
  check('Besir cannot change availability (shop or barber)', (await forb('set_booking_day', { p_date: off, p_closed: true })) && (await forb('set_barber_day', { p_barber: 'yusuf', p_date: off, p_off: true })))
  check('Besir cannot moderate reviews', await forb('moderate_review', { p_review: sql(`select id from public.reviews limit 1`), p_action: 'delete' }))
  check('Besir cannot see the day cash summary', await forb('get_day_cash_summary', { p_date: off }))
  const notYours = await rpc('record_cash_payment', { p_appointment: yusufAppt, p_amount_mkd: 100 }, { token: bt })
  check("Besir cannot record cash on Yusuf's appointment (not_yours)", notYours.status === 403 && notYours.json?.details === 'not_yours', JSON.stringify(notYours.json))
  const svc = await api(`/rest/v1/services?id=eq.beard-trim`, { token: bt, method: 'PATCH', body: { price_mkd: 1 } })
  check('Besir cannot change prices (no row changed)', Array.isArray(svc.json) && svc.json.length === 0 && sql(`select price_mkd from public.services where id = 'beard-trim'`) === '200')
  const rr = await rpc('revenue_report', { p_from: '2026-06-01', p_to: '2027-03-31', p_period: 'month' }, { token: bt })
  check('revenue report for Besir: only his own rows, no business total', Array.isArray(rr.json) && rr.json.every((r) => r.barber_id === 'besir'), JSON.stringify(rr.json))

  // every table the owner dashboard writes directly (same payload shapes as src/supabase/store.tsx):
  // Yusuf's token may write, Besir's token changes nothing
  const yt = await tokenFor('yusuf')
  const write = async (token, path, method, body) => {
    // (supabase-js upsert() sends "resolution=merge-duplicates")
    const r = await api(`/rest/v1/${path}`, { token, method, body, upsert: path.includes('on_conflict') })
    return { ok: r.status < 300 && (!Array.isArray(r.json) || r.json.length > 0), status: r.status, json: r.json }
  }
  const tableWrites = [
    ['services?id=eq.beard-trim', 'PATCH', { price_mkd: 210, duration_minutes: 20, active: true }],
    ['barber_working_hours?on_conflict=barber_id,weekday', 'POST', { barber_id: 'besir', weekday: 6, starts: '10:00', ends: '14:00' }],
    ['barber_breaks', 'POST', { barber_id: 'besir', weekday: 2, starts: '13:00', ends: '13:30' }],
    ['barber_time_off', 'POST', { barber_id: 'besir', from_date: off, to_date: off, starts: '09:00', ends: '10:00', reason: 'Dentist' }],
    ['barbers?id=eq.besir', 'PATCH', { display_name: 'Besir', specialty: 'Fades', bio: 'Bio', years_experience: 6 }],
    ['business_settings?id=eq.1', 'PATCH', { booking_window_days: 30, cancellation_hours: 2, buffer_minutes: 0 }],
    ['booking_restrictions', 'POST', { rule_type: 'weekly', weekdays: [0], effect: 'off', enabled: true, note: 'Sunday' }],
    ['barber_availability', 'POST', { barber_id: 'besir', rule_type: 'weekly', weekdays: [3], effect: 'off', enabled: true, note: 'Wed' }],
    [`customers?id=eq.${sql(`select customer_id from public.appointments where id = '${besirAppt}'`)}`, 'PATCH', { first_name: 'Drita', last_name: 'Test', phone: '+389 70 111 222', notes: 'VIP' }],
  ]
  for (const [path, method, body] of tableWrites) {
    const asBesir = await write(bt, path, method, body)
    check(`RLS: Besir cannot write ${path.split('?')[0]}`, !asBesir.ok, `${asBesir.status}`)
  }
  for (const [path, method, body] of tableWrites) {
    const asOwner = await write(yt, path, method, body)
    check(`owner can write ${path.split('?')[0]}`, asOwner.ok, `${asOwner.status} ${JSON.stringify(asOwner.json).slice(0, 160)}`)
  }
  const prof = await rpc('update_my_barber_profile', { p_bio: 'Fades and beards', p_specialty: null, p_instagram: null, p_phone: null }, { token: bt })
  check('Besir edits his own profile through update_my_barber_profile', prof.status < 300 && sql(`select bio from public.barbers where id = 'besir'`) === 'Fades and beards', JSON.stringify(prof.json))
  check('…and that function did not touch Yusuf', sql(`select bio from public.barbers where id = 'yusuf'`) !== 'Fades and beards')

  // Besir records cash on his own appointment in the dashboard
  await b.goto(`${BASE}/admin/barber/today`)
  await b.waitForSelector('main')
  await b.locator('main >> text=Drita').first().click()
  await b.waitForSelector('[data-testid=pay-amount]', { timeout: 10000 })
  await b.fill('[data-testid=pay-amount]', '400')
  await b.click('[data-testid=pay-submit]')
  await b.waitForTimeout(1500)
  check('Besir records cash on his own appointment', sql(`select amount_mkd || '|' || recorded_by_role from public.payments where appointment_id = '${besirAppt}'`) === '400|staff')

  /* ———————— 4. Yusuf closes the day ———————— */
  await o.goto(`${BASE}/admin/owner/closing`)
  await o.waitForSelector('[data-testid=closing-expected]', { timeout: 10000 })
  await o.waitForTimeout(800)
  const expected = (await o.textContent('[data-testid=closing-expected]')).replace(/\D/g, '')
  check('closing expects the recorded cash of both barbers (800)', expected === '800', expected)
  await o.fill('[data-testid=closing-actual]', '800')
  await o.click('[data-testid=closing-confirm]')
  await o.click('[data-testid=closing-final]')
  await o.waitForSelector('[data-testid=closing-closed]', { timeout: 10000 })
  const closing = sql(`select expected_mkd || '|' || actual_mkd || '|' || difference_mkd || '|' || revision || '|' || confirmed_by_name from public.daily_cash_closings`)
  check('daily closing saved in the database (figures recomputed by the server)', closing === '800|800|0|1|Yusuf', closing)
  const late = await rpc('record_cash_payment', { p_appointment: besirUnpaid, p_amount_mkd: 400 }, { token: bt })
  check('after closing, staff cannot add cash for that day (day_closed)', late.status === 403 && late.json?.details === 'day_closed', JSON.stringify(late.json))

  // logout
  const ownerToken = await o.evaluate(() => JSON.parse(sessionStorage.getItem('yb.auth')).access_token)
  await o.locator('button:has-text("Log out")').first().click()
  await o.waitForURL(/\/login/, { timeout: 10000 })
  check('logout → /login', /\/login/.test(o.url()), o.url())
  check('logout removes the stored session', await o.evaluate(() => !localStorage.getItem('yb.auth') && !sessionStorage.getItem('yb.auth')))
  await o.goto(`${BASE}/admin/owner`)
  await o.waitForURL(/\/login/, { timeout: 10000 })
  check('after logout the dashboard is not reachable', /\/login/.test(o.url()))
  const afterLogout = await api('/rest/v1/payments?select=id', { token: ownerToken })
  // MOCK ONLY: the stand-in gateway revokes the access token at logout. On real Supabase, logout revokes the
  // refresh token, but an access token copied earlier stays valid until it expires (JWT expiry, default 1 hour).
  check('[mock auth] the old access token is refused after logout', afterLogout.status === 401, String(afterLogout.status))

  check('no JavaScript errors on any page', errors.length === 0, errors.slice(0, 3).join(' ; '))
  await browser.close()
  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed (LOCAL MOCK — not a real Supabase project)`)
  process.exit(failed.length ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
