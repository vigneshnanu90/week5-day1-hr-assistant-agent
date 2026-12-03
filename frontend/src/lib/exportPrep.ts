import type { InterviewPrep, RoleProfile } from '../types'

const list = (items: string[]) => items.map((i) => `- ${i}`).join('\n')

export function toMarkdown(title: string, profile?: RoleProfile | null, prep?: InterviewPrep | null): string {
  const out: string[] = [`# ${title}: role & interview prep`, '']
  if (profile) {
    out.push(
      '## Role overview', profile.summary, '',
      '### Responsibilities', list(profile.responsibilities), '',
      '### Must-have skills', list(profile.must_have_skills), '',
      '### Nice-to-have skills', list(profile.nice_to_have_skills), '',
      '### Tools', profile.tools.join(', '), '',
      '### Experience', profile.experience_level, '',
      '### Career path', profile.career_path.join(' → '), '',
      '### Related roles', profile.related_roles.join(', '), '',
    )
  }
  if (prep) {
    out.push('## Interview questions', '')
    prep.questions.forEach((q, i) => {
      out.push(
        `### ${i + 1}. ${q.question}`,
        `*${q.category} · ${q.difficulty}*`, '',
        `**Model answer:** ${q.model_answer}`, '',
        `**What they look for:** ${q.what_they_look_for}`, '',
      )
    })
    out.push('## Preparation checklist', prep.prep_checklist.map((c) => `- [ ] ${c}`).join('\n'), '')
  }
  out.push('---', 'Role data grounded in O*NET (U.S. Department of Labor, CC BY 4.0).')
  return out.join('\n')
}

export function downloadMarkdown(title: string, profile?: RoleProfile | null, prep?: InterviewPrep | null) {
  const blob = new Blob([toMarkdown(title, profile, prep)], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-interview-prep.md`
  a.click()
  URL.revokeObjectURL(url)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Open a clean, printable page (use the browser's "Save as PDF"). */
export function printPrep(title: string, profile?: RoleProfile | null, prep?: InterviewPrep | null) {
  const ul = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
  const body: string[] = [`<h1>${esc(title)}</h1><p class="sub">Role &amp; interview preparation sheet</p>`]
  if (profile) {
    body.push(
      `<h2>Role overview</h2><p>${esc(profile.summary)}</p>`,
      `<h3>Responsibilities</h3>${ul(profile.responsibilities)}`,
      `<div class="cols"><div><h3>Must-have skills</h3>${ul(profile.must_have_skills)}</div>`,
      `<div><h3>Nice-to-have</h3>${ul(profile.nice_to_have_skills)}</div></div>`,
      `<h3>Tools</h3><p>${esc(profile.tools.join(', '))}</p>`,
      `<h3>Experience</h3><p>${esc(profile.experience_level)}</p>`,
      `<h3>Career path</h3><p>${esc(profile.career_path.join(' → '))}</p>`,
    )
  }
  if (prep) {
    body.push('<h2>Interview questions</h2>')
    prep.questions.forEach((q, i) => {
      body.push(
        `<div class="q"><div class="tag">${esc(q.category)} · ${esc(q.difficulty)}</div>` +
          `<h3>${i + 1}. ${esc(q.question)}</h3><p><b>Model answer:</b> ${esc(q.model_answer)}</p>` +
          `<p class="look"><b>What they look for:</b> ${esc(q.what_they_look_for)}</p></div>`,
      )
    })
    body.push(`<h2>Preparation checklist</h2><ul class="check">${prep.prep_checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`)
  }
  body.push('<p class="foot">Role data grounded in O*NET (U.S. Department of Labor, CC BY 4.0).</p>')

  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} – interview prep</title>
<style>
body{font:14px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#0f172a;max-width:780px;margin:32px auto;padding:0 24px}
h1{font-size:26px;margin:0}.sub{color:#64748b;margin:4px 0 20px}
h2{font-size:18px;border-bottom:2px solid #0ea5e9;padding-bottom:4px;margin-top:28px}
h3{font-size:14px;margin:14px 0 4px}ul{margin:4px 0;padding-left:20px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.q{break-inside:avoid;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;margin:10px 0}
.tag{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#0284c7}
.look{color:#475569}.check li{list-style:'☐  '}.foot{color:#94a3b8;font-size:11px;margin-top:32px}
</style></head><body>${body.join('')}</body></html>`)
  win.document.close()
  win.focus()
  win.print()
}
