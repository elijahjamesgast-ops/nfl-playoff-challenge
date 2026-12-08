'use strict';
const app=document.getElementById('app');const cfg=window.SITE_CONFIG||{};
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const readXml=async path=>{const r=await fetch(path+'?v='+Date.now());if(!r.ok)throw Error('Could not load '+path);const text=await r.text();const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Invalid XML in '+path);return doc};
const attrs=e=>Object.fromEntries([...e.attributes].map(a=>[a.name,a.value]));
let players=[],teams=[],scores={},rules={},slots=[];let submissionsOpen=true;
const hasBackend=()=>Boolean(cfg.supabaseUrl&&cfg.supabaseAnonKey);
function validate(picks){const errors=[];if(picks.length!==slots.length)errors.push('Select all '+slots.length+' players.');const ids=new Set(),nflTeams=new Set();for(let i=0;i<picks.length;i++){const p=players.find(x=>x.id===picks[i]);if(!p){errors.push('Unknown player in '+(slots[i]||'roster')+'.');continue}if(p.position!==slots[i])errors.push('Incorrect position in slot '+(i+1)+'.');if(ids.has(p.id))errors.push('The same player cannot be selected twice.');ids.add(p.id);if(!p.team||p.team==='FA')errors.push(p.name+' has no eligible NFL team.');else if(nflTeams.has(p.team))errors.push('Only one selection per NFL team: '+p.team+'.');nflTeams.add(p.team)}return [...new Set(errors)]}
const points=id=>{const s=scores[id]||{};return (Number(s.touchdowns)||0)*Number(rules.touchdownPoints||6)+(Number(s.fieldGoals)||0)*Number(rules.fieldGoalPoints||3)+(Number(s.safeties)||0)*Number(rules.safetyPoints||2)+(Number(s.adjustment)||0)};
const teamPoints=t=>t.picks.reduce((sum,id)=>sum+points(id),0);
function header(title,subtitle){return `<section class="intro"><h1>${escapeHtml(title)}</h1><p class="muted">${escapeHtml(subtitle)}</p></section>`}
function leaderboard(){const ordered=[...teams].sort((a,b)=>teamPoints(b)-teamPoints(a)||a.name.localeCompare(b.name));app.innerHTML=header('Playoff leaderboard','2026 NFL season · Cumulative postseason scoring')+`<section class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2>Standings</h2><a class="button" href="#/create">+ Create team</a></div>${ordered.length?`<table><thead><tr><th>Rank</th><th>Team / Owner</th><th class="right">Points</th></tr></thead><tbody>${ordered.map((t,i)=>`<tr><td class="rank">${i+1}</td><td><a href="#/team/${encodeURIComponent(t.id)}">${escapeHtml(t.name)}</a><div class="muted">${escapeHtml(t.owner)}</div></td><td class="right"><strong>${teamPoints(t)}</strong></td></tr>`).join('')}</tbody></table>`:'<p class="muted">No teams yet. Be the first to submit a lineup!</p>'}</section><div class="notice">Touchdowns scored or thrown: 6 points · Field goals: 3 points · D/ST safeties: 2 points · One player per NFL team. Scores update when data/scores.xml is updated.</div>`}
function detail(id){const t=teams.find(x=>x.id===id);if(!t){app.innerHTML=header('Team not found','Return to the leaderboard.')+'<a href="#/">← Leaderboard</a>';return}app.innerHTML=`<p><a href="#/">← Leaderboard</a></p>`+header(t.name,'Owner: '+t.owner)+`<section class="panel"><div class="score">${teamPoints(t)} pts</div><p class="muted">Total playoff points</p><table><thead><tr><th>Position</th><th>Player</th><th>NFL team</th><th class="right">Points</th></tr></thead><tbody>${t.picks.map((id,i)=>{const p=players.find(x=>x.id===id);return `<tr><td>${escapeHtml(slots[i])}</td><td>${escapeHtml(p?.name||'Unknown player')}</td><td>${escapeHtml(p?.team||'—')}</td><td class="right">${points(id)}</td></tr>`}).join('')}</tbody></table></section>`}
function create(){if(!submissionsOpen){app.innerHTML=header('Submissions closed','The organizer has closed new roster entries.')+'<a href="#/">← Leaderboard</a>';return}app.innerHTML=header('Create your team','Pick eight players and one D/ST. Each must belong to a different NFL team. Submissions are final.')+`<form class="panel" id="createForm"><div class="row"><div class="field"><label for="teamName">Team name</label><input id="teamName" maxlength="60" required placeholder="End Zone Elite"></div><div class="field"><label for="ownerName">Owner name</label><input id="ownerName" maxlength="60" required placeholder="Your name"></div></div><h2>Your roster</h2><div class="slots">${slots.map((pos,i)=>`<div class="slot"><label for="pick${i}">${pos} ${slots.slice(0,i+1).filter(x=>x===pos).length}</label><select id="pick${i}" required><option value="">Select ${pos}...</option>${players.filter(p=>p.position===pos&&p.team!=='FA').sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} — ${escapeHtml(p.team)}</option>`).join('')}</select><div class="hint" id="hint${i}">Choose a player</div></div>`).join('')}</div><div id="validation" aria-live="polite"></div><p class="muted">Once submitted, a team cannot be edited by its owner. The site administrator can edit XML data in GitHub.</p><button type="submit" id="submitBtn">Submit team</button></form>`;const form=document.getElementById('createForm');const selects=slots.map((_,i)=>document.getElementById('pick'+i));const box=document.getElementById('validation');function update(){const chosen=selects.map(s=>s.value);const usedTeams=new Set(chosen.map(id=>players.find(p=>p.id===id)?.team).filter(Boolean));selects.forEach((sel,i)=>{const current=sel.value;for(const opt of sel.options){if(!opt.value)continue;const p=players.find(x=>x.id===opt.value);opt.disabled=opt.value!==current&&usedTeams.has(p.team)}const p=players.find(x=>x.id===current);document.getElementById('hint'+i).textContent=p?p.team+' · '+p.name:'Choose a player'});const err=validate(chosen);box.innerHTML=chosen.every(Boolean)?`<div class="notice ${err.length?'error':'success'}">${err.length?escapeHtml(err.join(' ')):'✓ Valid roster — nine different NFL teams.'}</div>`:''}selects.forEach(s=>s.addEventListener('change',update));form.addEventListener('submit',async e=>{e.preventDefault();const name=document.getElementById('teamName').value.trim(),owner=document.getElementById('ownerName').value.trim(),picks=selects.map(s=>s.value);const errors=validate(picks);if(!name||!owner)errors.push('Enter a team and owner name.');if(errors.length){box.innerHTML=`<div class="notice error">${escapeHtml(errors.join(' '))}</div>`;return}if(!hasBackend()){box.innerHTML='<div class="notice error">Public submissions are not configured yet. The GitHub repository owner must complete the Supabase steps in SETUP.md. No team was saved.</div>';return}const btn=document.getElementById('submitBtn');btn.disabled=true;btn.textContent='Submitting…';try{const response=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/rest/v1/submissions',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+cfg.supabaseAnonKey,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({name,owner,picks})});if(!response.ok)throw Error('Submission rejected ('+response.status+'). Submissions may be closed; contact the organizer.');form.innerHTML='<div class="notice success"><h2>Team submitted!</h2><p>Your roster has been sent for publication. It will appear on the leaderboard after the next XML sync.</p><a href="#/">Return to leaderboard</a></div>'}catch(err){box.innerHTML=`<div class="notice error">${escapeHtml(err.message)}</div>`}finally{btn.disabled=false;btn.textContent='Submit team'}})}
function route() {
    const hash = decodeURIComponent(location.hash || '#/');

    if (hash === '#/create') {
        create();
    } else if (hash === '#/admin') {
        admin();
    } else if (hash === '#/info') {
        information();
    } else if (hash.startsWith('#/team/')) {
        detail(hash.slice(7));
    } else {
        leaderboard();
    }
}
async function start(){try{const [p,t,s,r]=await Promise.all(['data/players.xml','data/teams.xml','data/scores.xml','data/rules.xml'].map(readXml));players=[...p.querySelectorAll('player')].map(attrs);teams=[...t.querySelectorAll('team')].map(e=>({...attrs(e),picks:[...e.querySelectorAll('pick')].map(x=>x.getAttribute('playerId'))}));scores=Object.fromEntries([...s.querySelectorAll('score')].map(e=>[e.getAttribute('playerId'),attrs(e)]));rules=attrs(r.documentElement);slots=[...r.querySelectorAll('position')].flatMap(e=>Array(Number(e.getAttribute('count'))).fill(e.getAttribute('code')));if(hasBackend()){try{const res=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/rest/v1/competition_settings?select=submissions_open&id=eq.true',{headers:{apikey:cfg.supabaseAnonKey}});if(res.ok){const v=await res.json();submissionsOpen=v[0]?.submissions_open!==false}}catch(e){console.warn('Could not load submission status',e)}}window.addEventListener('hashchange',route);route()}catch(e){app.innerHTML=`<div class="notice error">Unable to load website data: ${escapeHtml(e.message)}. Use a web server or GitHub Pages, not a local file:// URL.</div>`}}
start();

// Administrator console. Supabase Auth checks the administrator's UUID on the server.
let adminSession=null;
const apiBase=()=>cfg.supabaseUrl.replace(/\/$/,'');
async function adminRequest(path,body,token){
 const response=await fetch(apiBase()+path,{method:'POST',headers:{'apikey':cfg.supabaseAnonKey,'Authorization':'Bearer '+(token||cfg.supabaseAnonKey),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.message||data.msg||data.error_description||('Request failed: '+response.status));
 return data;
}
const adminCommand=(action,payload={})=>adminRequest('/rest/v1/rpc/admin_command',{p_action:action,p_payload:payload},adminSession?.access_token);
function admin(){
 if(!hasBackend()){app.innerHTML=header('Admin','Configure Supabase first.');return}
 if(!adminSession){
  app.innerHTML=header('Administrator login','Only the authorized Supabase Auth account can change competition data.')+`<form class="panel" id="adminLogin"><div class="field"><label>Email</label><input id="adminEmail" type="email" required autocomplete="username"></div><div class="field"><label>Password</label><input id="adminPassword" type="password" required autocomplete="current-password"></div><button>Sign in</button><div id="adminNotice" aria-live="polite"></div></form>`;
  document.getElementById('adminLogin').onsubmit=async e=>{e.preventDefault();try{adminSession=await adminRequest('/auth/v1/token?grant_type=password',{email:document.getElementById('adminEmail').value,password:document.getElementById('adminPassword').value});await adminCommand('status');renderAdmin()}catch(err){adminSession=null;document.getElementById('adminNotice').innerHTML=`<div class="notice error">${escapeHtml(err.message)}</div>`}};
  return;
 }
 renderAdmin();
}
async function renderAdmin(){
 let status;
 try{status=await adminCommand('status')}catch(err){adminSession=null;app.innerHTML=header('Admin access denied',err.message)+'<a href="#/admin">Try again</a>';return}
 app.innerHTML=header('Competition administration','Changes to teams and scores are queued for the next GitHub XML synchronization.')+`<section class="panel"><h2>Submission control</h2><p>Current status: <strong>${status.submissions_open?'OPEN':'CLOSED'}</strong></p><button id="toggleSubmissions">${status.submissions_open?'Close':'Reopen'} submissions</button><button class="secondary" id="adminLogout" style="margin-left:10px">Log out</button></section><section class="panel"><h2>Edit or delete a team</h2><div class="field"><label>Team</label><select id="adminTeam"><option value="">Choose a team</option>${teams.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} — ${escapeHtml(t.owner)}</option>`).join('')}</select></div><div id="teamEditor"></div></section><section class="panel"><h2>Manual score correction</h2><p class="muted">Set an adjustment in points (positive or negative) for a player. This replaces the player's existing adjustment; it does not add to it.</p><div class="field"><label>Player</label><select id="scorePlayer">${players.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.team)})</option>`).join('')}</select></div><div class="field"><label>Point adjustment</label><input type="number" id="scoreAdjustment" value="0" min="-100000" max="100000" step="1"></div><button id="saveScore">Queue score correction</button></section><div id="adminNotice" aria-live="polite"></div>`;
 const notice=msg=>document.getElementById('adminNotice').innerHTML=`<div class="notice">${escapeHtml(msg)}</div>`;
 document.getElementById('adminLogout').onclick=()=>{adminSession=null;admin()};
 document.getElementById('toggleSubmissions').onclick=async()=>{try{await adminCommand('set_open',{open:!status.submissions_open});submissionsOpen=!status.submissions_open;renderAdmin()}catch(e){notice(e.message)}};
 document.getElementById('adminTeam').onchange=()=>{
  const t=teams.find(x=>x.id===document.getElementById('adminTeam').value),box=document.getElementById('teamEditor');if(!t){box.innerHTML='';return}
  box.innerHTML=`<div class="row"><div class="field"><label>Team name</label><input id="editName" maxlength="60" value="${escapeHtml(t.name)}"></div><div class="field"><label>Owner name</label><input id="editOwner" maxlength="60" value="${escapeHtml(t.owner)}"></div></div><div class="slots">${slots.map((pos,i)=>`<div class="field"><label>${pos} ${i+1}</label><select id="editPick${i}">${players.filter(p=>p.position===pos&&p.team!=='FA').map(p=>`<option value="${escapeHtml(p.id)}" ${p.id===t.picks[i]?'selected':''}>${escapeHtml(p.name)} — ${escapeHtml(p.team)}</option>`).join('')}</select></div>`).join('')}</div><button id="saveTeam">Queue team edit</button><button class="secondary" id="deleteTeam" style="margin-left:10px">Delete team</button>`;
  document.getElementById('saveTeam').onclick=async()=>{const picks=slots.map((_,i)=>document.getElementById('editPick'+i).value),errors=validate(picks);if(errors.length){notice(errors.join(' '));return}try{await adminCommand('edit_team',{id:t.id,name:document.getElementById('editName').value.trim(),owner:document.getElementById('editOwner').value.trim(),picks});notice('Team edit queued. Run Publish submissions to XML in GitHub Actions to publish.') }catch(e){notice(e.message)}};
  document.getElementById('deleteTeam').onclick=async()=>{if(!confirm('Permanently remove '+t.name+' from the published leaderboard?'))return;try{await adminCommand('delete_team',{id:t.id});notice('Deletion queued. Run GitHub XML sync to publish.') }catch(e){notice(e.message)}};
 };
 document.getElementById('saveScore').onclick=async()=>{try{await adminCommand('score_override',{playerId:document.getElementById('scorePlayer').value,adjustment:Number(document.getElementById('scoreAdjustment').value)});notice('Score correction queued. Run GitHub XML sync to publish.')}catch(e){notice(e.message)}};
}

function information() {
    const counts = Object.entries(
        slots.reduce((a, pos) => {
            a[pos] = (a[pos] || 0) + 1;
            return a;
        }, {})
    );

    const td = Number(rules.touchdownPoints || 6);
    const fg = Number(rules.fieldGoalPoints || 3);
    const test = rules.scoringMode === 'test';

    app.innerHTML = header(
        'Rules & Information',
        'Everything you need to know about the NFL Playoff Challenge.'
    ) + `

    <section class="panel">
        <h2>How to Play</h2>

        <p>
            Build a roster of eight NFL players and one defense/special teams (DST).
            Your fantasy team earns points based on your
            players' performances throughout the NFL playoffs.
            The fantasy team with the most total points wins.
        </p>

        <p>
            When a player's NFL team is eliminated,
            that player keeps all previously earned points
            but cannot earn additional points.
        </p>

        <a class="button" href="#/create">Create Your Team</a>
    </section>

    <section class="panel">
        <h2>Roster Requirements</h2>

        <table>
            <thead>
                <tr>
                    <th>Position</th>
                    <th class="right">Required</th>
                </tr>
            </thead>
            <tbody>
                ${counts.map(([pos, n]) => `
                    <tr>
                        <td>${pos}</td>
                        <td class="right">${n}</td>
                    </tr>
                `).join('')}

                <tr>
                    <td><strong>Total Roster Slots</strong></td>
                    <td class="right">
                        <strong>${slots.length}</strong>
                    </td>
                </tr>
            </tbody>
        </table>

        <div class="notice">
            Only one roster selection (player or D/ST) may be selected from each NFL team.
        </div>
    </section>

    <section class="panel">
        <h2>Scoring System</h2>

        <table>
            <thead>
                <tr>
                    <th>Statistic</th>
                    <th class="right">Points</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>Passing Touchdown</td>
                    <td class="right">${td}</td>
                </tr>
                <tr>
                    <td>Rushing Touchdown</td>
                    <td class="right">${td}</td>
                </tr>
                <tr>
                    <td>Receiving Touchdown</td>
                    <td class="right">${td}</td>
                </tr>
                <tr>
                    <td>Other Credited Touchdowns</td>
                    <td class="right">${td}</td>
                </tr>
                <tr>
                    <td>D/ST touchdown (defensive or special teams)</td><td class="right">${td}</td></tr><tr><td>D/ST safety</td><td class="right">${Number(rules.safetyPoints || 2)}</td></tr><tr><td>Made Field Goal</td>
                    <td class="right">${fg}</td>
                </tr>
                <tr>
                    <td>Extra Point</td>
                    <td class="right">0</td>
                </tr>
                <tr>
                    <td>Two-Point Conversion</td>
                    <td class="right">0</td>
                </tr>
                <tr>
                    <td>Passing, Rushing or Receiving Yards</td>
                    <td class="right">0</td>
                </tr>
            </tbody>
        </table>

        <h3>Scoring Examples</h3>

        <p>
            A quarterback throws three touchdowns and
            rushes for one touchdown:
            <strong>${4 * td} points.</strong>
        </p>

        <p>
            A wide receiver catches two touchdowns:
            <strong>${2 * td} points.</strong>
        </p>

        <p>
            A kicker makes three field goals:
            <strong>${3 * fg} points.</strong>
        </p>
    </section>

    <section class="panel">
        <h2>Team Submission Rules</h2>

        <ul>
            <li>Each roster must contain all required positions.</li>
            <li>Only one selection per NFL team is allowed.</li>
            <li>Rosters are final once submitted.</li>
            <li>Participants cannot trade or replace players.</li>
            <li>Eliminated players cannot be replaced.</li>
        </ul>

        <p>
            Submissions are currently
            <strong>${submissionsOpen ? 'OPEN' : 'CLOSED'}</strong>.
        </p>
    </section>

    <section class="panel">
        <h2>Automatic Score Updates</h2>

        <p>
            Player statistics are automatically retrieved
            from ESPN throughout the competition.
        </p>

        <p>
            The leaderboard displays cumulative fantasy points
            earned throughout the competition.
            Updates may be delayed during live games.
        </p>

        <p>
            Administrators may manually correct scoring errors.
        </p>

        <a class="button" href="#/">View Leaderboard</a>
    </section>

    <section class="panel">
        <h2>Competition Status</h2>

        ${test ? `
            <div class="notice">
                <strong>Regular-Season Testing Mode</strong>
                <p>
                    The website is currently being tested using
                    regular-season NFL games. These scores
                    are not official playoff scores.
                </p>
            </div>
        ` : `
            <div class="notice">
                <strong>Official Playoff Scoring Mode</strong>
                <p>
                    Only NFL postseason games count toward
                    the competition.
                </p>
            </div>
        `}

        <p>
            Official competition: 2026 NFL season playoffs,
            January–February 2027.
        </p>
    </section>
    `;
}
