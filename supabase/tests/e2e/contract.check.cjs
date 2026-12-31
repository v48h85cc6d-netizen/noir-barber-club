// LOCAL CONTRACT CHECK — compares what the frontend sends with the real database schema (the migrations
// installed by stack.sh). For every `rpc('name', { ... })` in src/supabase: the function exists, every
// argument name is a real parameter, and no required parameter is missing. For every
// `.from('table').insert/update/upsert({ ... })` and `.eq('column', …)`: the table and columns exist and the
// signed-in role (`authenticated`) holds the column privilege. Catches renamed parameters/columns
// that would only fail on the real project.  env: E2E_PSQL (stack.sh env file)
const { readFileSync, readdirSync } = require('node:fs')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')

const [psqlBin, ...psqlArgs] = process.env.E2E_PSQL.split(' ')
const sql = (q) => execFileSync(psqlBin, [...psqlArgs, '-F', '\t', '-c', q], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).map((l) => l.split('\t'))
const dir = join(__dirname, '../../../src/supabase')
const files = [...readdirSync(dir).map((f) => join(dir, f)), join(__dirname, '../../../src/lib/supabase.ts')]

// —— the database side ——
const params = new Map() // fn → [{ name, required }]
for (const [fn, name, def] of sql(`select r.routine_name, p.parameter_name, coalesce(p.parameter_default, '') from information_schema.routines r
    left join information_schema.parameters p on p.specific_name = r.specific_name and p.parameter_mode = 'IN'
    where r.routine_schema = 'public' order by r.routine_name, p.ordinal_position`)) {
  if (!params.has(fn)) params.set(fn, [])
  if (name) params.get(fn).push({ name, required: def === '' })
}
const execOk = new Set(sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`).map((r) => r[0]))
const columns = new Map()
for (const [t, c] of sql(`select table_name, column_name from information_schema.columns where table_schema = 'public'`)) {
  if (!columns.has(t)) columns.set(t, new Set())
  columns.get(t).add(c)
}
const colPriv = (t, c, p) => sql(`select has_column_privilege('authenticated', 'public.${t}', '${c}', '${p}')`)[0][0] === 't'
const tablePriv = (t, p) => sql(`select has_table_privilege('authenticated', 'public.${t}', '${p}')`)[0][0] === 't'

// —— the frontend side ——
function objectAt(src, i) {
  // the `{ … }` literal starting at src[i] → its top-level keys (shorthand and spreads too)
  let depth = 0
  let j = i
  for (; j < src.length; j++) {
    if (src[j] === '{' || src[j] === '(' || src[j] === '[') depth++
    else if (src[j] === '}' || src[j] === ')' || src[j] === ']') {
      depth--
      if (depth === 0) break
    }
  }
  const body = src.slice(i + 1, j)
  const keys = []
  const spreads = []
  let d = 0
  let token = ''
  const flush = () => {
    const t = token.replace(/\/\/[^\n]*/g, '').trim()
    token = ''
    if (!t) return
    const spread = t.match(/^\.\.\.(\w+)/)
    if (spread) return spreads.push(spread[1])
    const k = t.match(/^(\w+)\s*(:|$)/)
    if (k) keys.push(k[1])
  }
  for (const ch of body) {
    if ('{(['.includes(ch)) d++
    if ('})]'.includes(ch)) d--
    if (ch === ',' && d === 0) flush()
    else token += ch
  }
  flush()
  return { keys, spreads }
}
function keysOfVariable(src, at, name) {
  // `const name = { … }` and `name.key = …` written shortly before the call
  const before = src.slice(Math.max(0, at - 900), at)
  const keys = new Set()
  const decl = before.lastIndexOf(`const ${name}`)
  if (decl >= 0) {
    const brace = before.indexOf('{', decl)
    const eq = before.indexOf('=', decl)
    if (brace >= 0 && brace < before.indexOf('\n', decl) && brace > eq) objectAt(before, brace).keys.forEach((k) => keys.add(k))
  }
  for (const m of before.matchAll(new RegExp(`\\b${name}\\.(\\w+)\\s*=`, 'g'))) keys.add(m[1])
  // `const name = Object.fromEntries(Object.entries(other)…)` → the keys of `other`
  const from = before.match(new RegExp(`const ${name} = Object\\.fromEntries\\(Object\\.entries\\((\\w+)\\)`))
  if (from) keysOfVariable(src, at, from[1]).forEach((k) => keys.add(k))
  return [...keys]
}

const results = []
const check = (name, ok, info = '') => {
  results.push(ok)
  if (!ok) console.log(`FAIL  ${name}${info ? `  — ${info}` : ''}`)
}
let rpcCount = 0
let writeCount = 0
for (const f of files) {
  const src = readFileSync(f, 'utf8')
  const rel = f.slice(f.indexOf('src/'))
  for (const m of src.matchAll(/rpc(?:<(?:[^()]|\([^()]*\))*?>)?\(\s*'([a-z_]+)'\s*(,\s*)?/g)) {
    rpcCount++
    const fn = m[1]
    const line = src.slice(0, m.index).split('\n').length
    const where = `${rel}:${line} ${fn}`
    check(`${where}: function exists`, params.has(fn))
    if (!params.has(fn)) continue
    check(`${where}: callable by the website roles`, execOk.has(fn))
    const sent = m[2] && src[m.index + m[0].length] === '{' ? objectAt(src, m.index + m[0].length).keys : []
    const known = params.get(fn)
    for (const k of sent) check(`${where}: parameter ${k}`, known.some((p) => p.name === k), `known: ${known.map((p) => p.name).join(', ')}`)
    for (const p of known.filter((x) => x.required)) check(`${where}: required ${p.name} sent`, sent.includes(p.name))
  }
  for (const m of src.matchAll(/from\('([a-z_]+)'\)/g)) {
    const t = m[1]
    const line = src.slice(0, m.index).split('\n').length
    const where = `${rel}:${line} ${t}`
    check(`${where}: table exists`, columns.has(t))
    if (!columns.has(t)) continue
    const chain = src.slice(m.index, src.indexOf('\n', m.index) === -1 ? undefined : src.indexOf('\n', m.index))
    const w = chain.match(/\.(insert|update|upsert)\(\s*/)
    if (w) {
      writeCount++
      const priv = w[1] === 'update' ? 'UPDATE' : 'INSERT'
      const at = m.index + w.index + w[0].length
      let keys = []
      if (src[at] === '{') {
        const o = objectAt(src, at)
        keys = [...o.keys, ...o.spreads.flatMap((s) => keysOfVariable(src, m.index, s))]
      } else keys = keysOfVariable(src, m.index, src.slice(at).match(/^\w+/)[0])
      check(`${where}: ${w[1]} has columns`, keys.length > 0)
      for (const k of keys) {
        check(`${where}: column ${k}`, columns.get(t).has(k))
        if (columns.get(t).has(k)) check(`${where}: ${priv} on ${k} granted to signed-in staff`, colPriv(t, k, priv))
      }
      if (w[1] === 'upsert') for (const k of keys) check(`${where}: upsert also needs UPDATE on ${k}`, colPriv(t, k, 'UPDATE'))
    }
    if (/\.delete\(\)/.test(chain)) {
      writeCount++
      check(`${where}: DELETE granted`, tablePriv(t, 'DELETE'))
    }
    for (const e of chain.matchAll(/\.(eq|order|gte|lte|in)\('([a-z_]+)'/g)) check(`${where}: filter column ${e[2]}`, columns.get(t).has(e[2]))
    const oc = chain.match(/onConflict: '([a-z_,]+)'/)
    if (oc) for (const c of oc[1].split(',')) check(`${where}: onConflict column ${c}`, columns.get(t).has(c))
  }
}
const failed = results.filter((x) => !x).length
console.log(`contract: ${rpcCount} function calls and ${writeCount} table writes checked — ${results.length - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
