// Het tabblad Jeugd: elftalkeuze, wedstrijden, talenten, scoutreizen, topscorers en stand.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { Engine } from './engine.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));
const cijfer = n => n.toFixed(1).replace('.', ',');

function locked(level) {
    return `<h2>Jeugdacademie</h2><div class="card" style="text-align:center; padding:32px 20px">
        <div style="font-size:36px">🔒</div><h3>De academie is nog dicht</h3>
        <p class="muted">Vanaf <strong>trainingscomplex niveau ${CONFIG.youth.unlockLevel}</strong> krijg je drie jeugdelftallen: onder 15, onder 18 en onder 20. Je zit nu op niveau ${level}.</p>
        <button class="primary" data-nav-tab="club">Naar faciliteiten</button></div>`;
}

// Eén talent: gezicht, rating, cijfer van de scout, groei, en alle knoppen in beeld
function talentRow(p, worstXI) {
    const Y = CONFIG.youth, d = p.ovr - (p.y?.s ?? p.ovr), full = p.ovr >= p.potential;
    const tags = [
        `<span class="ya-grade ya-${p.scoutGrade}" title="Oordeel van de scout: ${Engine.youthGradeMeaning(p.scoutGrade)}">${p.scoutGrade || '?'}</span>`,
        p.isNew === Store.state.game.season ? '<span class="mk-tag">Nieuw</span>' : '',
        p.age >= 19 ? '<span class="mk-tag mk-warn">Laatste jaar</span>' : '',
        p.age >= Y.minAgePro && p.ovr >= worstXI ? '<span class="mk-tag mk-up">Klaar voor het eerste</span>' : '',
        d > 0 ? `<span class="mk-tag mk-up">+${d} dit seizoen</span>` : ''
    ].join('');
    const stats = p.y?.a ? `${p.y.a} duel${p.y.a === 1 ? '' : 's'} · ${p.y.g} goal${p.y.g === 1 ? '' : 's'} · cijfer ${cijfer(p.y.r / p.y.a)}` : 'Nog niet gespeeld dit seizoen';
    const opts = Object.entries(Engine.YOUTH_FOCUS).map(([f, l]) => `<option value="${f}" ${p.focus === f ? 'selected' : ''}>${l}${Engine.youthFocusFit(p, f) > 0 ? ' ✓' : ''}</option>`).join('');
    return `<div class="ya-row">
        <div class="ya-who" data-player-profile="${p.id}" role="button" tabindex="0" aria-label="Profiel van ${esc(p.name)}">
            <div class="mk-face">${UTILS.getPlayerFace(p, 40, { club: Store.state.club.name })}</div>
            <div class="mk-main"><strong>${p.flag || ''} ${esc(p.name)}</strong><span class="muted">${p.pos} · ${p.age} jr · ${stats}</span></div>
            <div class="mk-ovr">${p.ovr}</div>
        </div>
        <div class="mk-tags ya-tags">${tags}</div>
        <div class="ya-prog" role="img" aria-label="${full ? 'Plafond bereikt' : `${Math.round(p.prog * 100)}% op weg naar ${p.ovr + 1}`}"><div class="ya-bar"><i style="width:${full ? 100 : Math.round(Math.min(1, p.prog) * 100)}%" class="${full ? 'full' : ''}"></i></div><span class="muted">${full ? 'Plafond bereikt' : `naar ${p.ovr + 1}`}</span></div>
        <div class="ya-actions">
            <label class="ya-focus"><span class="muted">Training</span><select aria-label="Training van ${esc(p.name)}" onchange="Engine.setYouthFocus('${p.id}', this.value)">${opts}</select></label>
            <button type="button" class="secondary ya-extra ${p.extra ? 'on' : ''}" aria-pressed="${!!p.extra}" onclick="Engine.toggleYouthExtra('${p.id}')">${p.extra ? '★' : '☆'} Extra</button>
            ${p.age >= Y.minAgePro ? `<button type="button" class="primary btn-sign" data-id="${p.id}" title="Profcontract voor ${UTILS.fmtMoney(Y.contractCost)}: hij gaat naar het eerste elftal">Contract</button>` : ''}
        </div>
    </div>`;
}

function candidates(cand) {
    const T = CONFIG.youth.teams[cand.k];
    return `<div class="card ya-cand"><h3 style="margin-top:0">🔎 Terug van de scoutreis</h3><p class="muted" style="margin:0 0 4px">Kies één talent voor ${T.name.toLowerCase()}.</p>
        ${cand.list.map(p => `<div class="ya-row"><div class="ya-who">
            <div class="mk-face">${UTILS.getPlayerFace(p, 40, { club: 'Vrije speler' })}</div>
            <div class="mk-main"><strong>${p.flag || ''} ${esc(p.name)}</strong><span class="muted">${p.pos} · ${p.age} jr · rating ${p.ovr}</span><span><span class="ya-grade ya-${p.scoutGrade}">${p.scoutGrade}</span> ${Engine.youthGradeMeaning(p.scoutGrade)}</span></div>
            <button type="button" class="primary" aria-label="Kies ${esc(p.name)}" onclick="Engine.pickScouted('${p.id}')">Kies</button></div></div>`).join('')}
        <button type="button" class="secondary" style="width:100%; margin-top:10px" onclick="Engine.pickScouted(null)">Geen van drieën</button></div>`;
}

export function YouthAcademyView() {
    const d = document.createElement('div'), s = Store.state, Y = CONFIG.youth, lvl = s.club.facilities.training;
    const before = s.youth && s.youth.season === s.game.season && s.youth.div === s.club.division;
    const y = Engine.ensureYouth();
    if(!y) { d.innerHTML = locked(lvl); return d; }
    if(!before) Store.save();
    const k = y.teams[s.ui.youthTeam] ? s.ui.youthTeam : 'o18', T = Y.teams[k], t = y.teams[k];
    const squad = Engine.youthSquad(k), table = Engine.youthTable(k), played = t.res.length;
    const mark = r => r.f > r.a ? ['W', 'win'] : r.f === r.a ? ['G', 'draw'] : ['V', 'loss'];

    // Elftalkeuze met plek en laatste uitslag
    const tabs = Engine.YOUTH_KEYS.map(x => {
        const rank = Engine.youthTable(x).findIndex(r => r.you) + 1, last = y.teams[x].res[y.teams[x].res.length - 1];
        return `<button type="button" class="ya-tab ${x === k ? 'active' : ''}" data-youth-team="${x}" aria-pressed="${x === k}"><span>${Y.teams[x].name}</span><strong>${y.teams[x].res.length ? `${rank}e` : '-'}</strong><small>${last ? `<i class="ya-dot ${mark(last)[1]}"></i>${last.f}-${last.a}` : 'nog geen duel'}</small></button>`;
    }).join('');

    // Meldingen
    const notes = [];
    if(Engine._roundNr() - y.opened < 3) notes.push(`🎓 <span><strong>Je hebt drie jeugdelftallen.</strong> Ze spelen elke ronde tegen dezelfde club als jouw eerste. Talenten groeien door te spelen en te trainen.</span>`);
    if(y.intake?.n) notes.push(`✨ <span><strong>Nieuwe lichting:</strong> ${y.intake.n} jongens van 13 zijn begonnen bij onder 15${y.intake.best === 'A' ? ', met een toptalent!' : '.'}</span>`);
    const lastYear = squad.filter(p => p.age >= 19);
    if(lastYear.length) notes.push(`⏳ <span><strong>Laatste jaar:</strong> ${lastYear.map(p => esc(p.name)).join(', ')} vertrek${lastYear.length > 1 ? 'ken' : 't'} na dit seizoen zonder contract.</span>`);
    const surplus = s.game.day >= 17 ? Engine.youthSurplus().filter(p => Engine.youthTeamOf(p) === k) : [];
    if(surplus.length) notes.push(`👋 <span><strong>Volgend seizoen is er te weinig plek.</strong> Waarschijnlijk valt af: ${surplus.map(p => esc(p.name)).join(', ')}. Met extra training blijft een talent altijd.</span>`);

    // Wedstrijden
    const last = t.res[played - 1], next = Engine.getMyNextMatch();
    const match = `<div class="card ya-match">
        ${last ? `<div><span class="muted">Vorige ronde</span><div><i class="ya-dot ${mark(last)[1]}"></i><strong>${last.f}-${last.a}</strong> ${last.h ? 'thuis' : 'uit'} tegen ${esc(last.o)}</div>${last.s ? `<small class="muted">⚽ ${esc(last.s)}</small>` : ''}</div>` : ''}
        ${next ? `<div><span class="muted">Volgende ronde</span><div>${next.isHome ? 'Thuis' : 'Uit'} tegen <strong>${esc(Engine.youthClubName(next.opponent.name))}</strong></div></div>` : ''}
    </div>`;

    // Scoutreis
    const left = Engine.youthTripsLeft(), cost = Engine.youthTripCost(), room = Engine.youthRoom(k);
    const why = !left ? 'Je reizen zijn op. Volgend seizoen weer.' : !room ? `${T.name} zit vol.` : s.club.budget < cost ? 'Te weinig budget.' : `Je krijgt drie talenten te zien en kiest er één.`;
    const scout = y.cand ? candidates(y.cand) : `<div class="card ya-scout"><div><strong>🔎 Scoutreis voor ${T.name.toLowerCase()}</strong><div class="muted">Nog ${left} van ${Engine.youthTripsMax()} dit seizoen · ${UTILS.fmtMoney(cost)}<br>${why}</div></div>
        <button type="button" class="primary" id="btn-scout" ${left && room && s.club.budget >= cost ? '' : 'disabled'}>Op reis</button></div>`;

    // Talenten
    const xi = Engine.getLineupPlayers().map(p => p.ovr);
    // 'Klaar voor het eerste': beter dan je zwakste basisspeler en niet ver onder het gemiddelde
    const worst = xi.length ? Math.max(Math.min(...xi), xi.reduce((a, b) => a + b, 0) / xi.length - 6) : 99;
    const list = squad.length ? squad.map(p => talentRow(p, worst)).join('') : '<p class="muted" style="text-align:center; padding:16px">Geen talenten in dit elftal. Stuur een scout op pad.</p>';
    const extra = (s.youthAcademy || []).filter(p => p.extra);
    const grown = (y.last?.grown || []).filter(g => squad.some(p => p.id === g.id));

    // Topscorers, stand en uitslagen
    const scorers = Engine.youthTopScorers(k), me = table.findIndex(r => r.you);
    const tableRow = (r, i) => `<tr class="${r.you ? 'row-me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.played}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><strong>${r.pts}</strong></td></tr>`;
    const head = '<thead><tr><th>#</th><th>Club</th><th>G</th><th>DS</th><th>Pt</th></tr></thead>';
    const from = Math.max(0, Math.min(table.length - 5, me - 2));

    d.innerHTML = `<h2>Jeugdacademie <span class="badge">Niveau ${lvl}</span></h2>
        <div class="ya-tabs">${tabs}</div>
        ${notes.length ? `<div class="alert-list">${notes.map(n => `<div class="alert-row info">${n}</div>`).join('')}</div>` : ''}
        ${y.cand ? scout : ''}
        ${match}
        ${y.cand ? '' : scout}
        <div class="ya-head"><h3>Talenten <span class="muted" style="font-weight:500">(${squad.length} van ${T.cap})</span></h3><div class="ya-slots"><span class="muted">Extra training: ${Engine.youthExtraCount()} van ${Y.extraSlots}</span><button type="button" class="secondary" onclick="Engine.autoYouthExtra()">Trainer kiest</button></div></div>
        ${extra.length ? `<p class="ya-grown">★ Krijgt nu extra training: ${extra.map(p => `<strong>${esc(p.name)}</strong> (${Y.teams[Engine.youthTeamOf(p)].short})`).join(', ')}</p>` : ''}
        ${grown.length ? `<p class="ya-grown">📈 Vorige ronde beter geworden: ${grown.map(g => `<strong>${esc(g.n)}</strong> (${g.o})`).join(', ')}</p>` : ''}
        <div class="card mk-list ya-list">${list}</div>
        <div class="ya-cols">
            <div class="card"><h3 style="margin-top:0">⚽ Topscorers ${T.short}</h3>${scorers.length ? `<table><tbody>${scorers.map((x, i) => `<tr><td>${i + 1}</td><td>${x.id ? `<strong>${esc(x.name)}</strong>` : `${esc(x.name)} <span class="muted" style="font-size:12px">clubjongen</span>`}</td><td style="text-align:right"><strong>${x.g}</strong></td></tr>`).join('')}</tbody></table><p class="muted" style="font-size:12px; margin-bottom:0">Clubjongens vullen het elftal aan als je minder dan elf talenten hebt.</p>` : '<p class="muted">Nog geen doelpunten.</p>'}</div>
            <div class="card"><h3 style="margin-top:0">🏆 Stand ${T.short}</h3><table>${head}<tbody>${table.slice(from, from + 5).map((r, i) => tableRow(r, from + i)).join('')}</tbody></table>
                <details><summary>Hele stand</summary><table>${head}<tbody>${table.map(tableRow).join('')}</tbody></table></details>
                ${played ? `<details><summary>Alle uitslagen (${played})</summary><div class="ya-results">${[...t.res].reverse().map(r => `<div><i class="ya-dot ${mark(r)[1]}"></i><strong>${r.f}-${r.a}</strong><span>${r.h ? 'thuis' : 'uit'} tegen ${esc(r.o)}${r.s ? `<br><small class="muted">${esc(r.s)}</small>` : ''}</span><span class="muted">ronde ${r.d}</span></div>`).join('')}</div></details>` : ''}</div>
        </div>
        <details class="card ya-help"><summary><strong>Hoe werkt de academie?</strong></summary>
            <p>Elke zomer beginnen ${Y.intake[0]} tot ${Y.intake[1]} jongens van 13. Ze schuiven vanzelf door van onder 15 naar onder 18 en onder 20. Op hun 20e vertrekken ze als je ze geen contract hebt gegeven. Een contract mag vanaf ${Y.minAgePro} jaar.</p>
            <p>Het cijfer is een schatting van de scout: <span class="ya-grade ya-A">A</span> ${Engine.youthGradeMeaning('A')}, <span class="ya-grade ya-B">B</span> ${Engine.youthGradeMeaning('B')}, <span class="ya-grade ya-C">C</span> ${Engine.youthGradeMeaning('C')}, <span class="ya-grade ya-D">D</span> ${Engine.youthGradeMeaning('D')}. Elke zomer kijkt de scout opnieuw en vergist hij zich minder vaak.</p>
            <p>Extra training laat een talent ${Math.round((Y.extraFactor - 1) * 100)}% sneller groeien. Een training met ✓ past bij zijn positie. Nu groeit een talent ongeveer ${cijfer(Engine.youthGrowthPerSeason())} punten per seizoen; een beter trainingscomplex en een goed hoofd jeugdopleiding maken dat sneller.</p></details>`;
    return d;
}
