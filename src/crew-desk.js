import { RIVALS, RIVAL_CHALLENGES, teamStandings } from './career-crew.js';
import { element } from './hud.js';
import { formatCredits } from './profile.js';

export function createCrewDesk(actions) {
  const status = element('career-office-status');
  const season = element('team-season');
  const name = element('team-name');
  let profile;
  season.replaceChildren(...Array.from({ length: 6 }, (_, i) => new Option(String(i + 1), String(i + 1))));
  season.addEventListener('change', () => updateBoard());
  element('team-name-form').addEventListener('submit', event => {
    event.preventDefault();
    status.textContent = actions.teamName(name.value) ? 'Team name saved.' : 'Use 1-24 letters, numbers, spaces, apostrophes, dots or hyphens.';
  });
  element('team-release').addEventListener('click', () => {
    if (actions.teammate(null)) status.textContent = 'Racing solo. Signed drivers and previous team points are saved.';
  });
  const rivalCards = RIVALS.map(driver => {
    const card = document.createElement('article'); card.className = 'driver-card'; card.dataset.rival = driver.id;
    card.innerHTML = '<div class="crew-driver"><span class="crew-avatar" aria-hidden="true"></span><div><h3></h3><span></span></div></div><strong class="rival-record"></strong><h4></h4><p></p><progress></progress><small></small><button type="button"></button>';
    card.querySelector('.crew-avatar').style.setProperty('--crew-color', driver.color);
    card.querySelector('h3').textContent = driver.name;
    card.querySelector('.crew-driver div > span').textContent = driver.style;
    card.querySelector('button').addEventListener('click', () => {
      const active = profile.rivalry.active === driver.id;
      if (actions.rivalry(active ? null : driver.id)) status.textContent = active ? 'Challenge paused. Progress saved.' : driver.name + ' challenged. Your next completed solo race counts.';
    });
    element('rival-cards').append(card); return card;
  });
  const teammateCards = [...RIVALS].sort((a, b) => a.fee - b.fee).map(driver => {
    const card = document.createElement('article'); card.className = 'driver-card'; card.dataset.teammate = driver.id;
    card.innerHTML = '<div class="crew-driver"><span class="crew-avatar" aria-hidden="true"></span><div><h3></h3><span></span></div></div><p></p><strong></strong><small></small><button type="button"></button>';
    card.querySelector('.crew-avatar').style.setProperty('--crew-color', driver.color);
    card.querySelector('h3').textContent = driver.name;
    card.querySelector('.crew-driver div > span').textContent = driver.style;
    card.querySelector('button').addEventListener('click', () => {
      if (actions.teammate(driver.id)) status.textContent = driver.name + ' joins your team. Both drivers score in your next Career feature.';
    });
    element('teammate-cards').append(card); return { driver, card };
  });
  function updateBoard() {
    if (!profile) return;
    const board = teamStandings(profile, Number(season.value));
    element('team-rounds').textContent = board.rounds + '/10 scored rounds / two drivers per team / best event scores';
    element('team-standings').replaceChildren(...board.rows.map((entry, index) => {
      const row = document.createElement('li'); row.classList.toggle('player', entry.id === 0);
      const rank = document.createElement('b'), label = document.createElement('span'), points = document.createElement('strong');
      rank.textContent = String(index + 1); label.textContent = entry.name; points.textContent = entry.points + ' PTS';
      row.append(rank, label, points); return row;
    }));
  }
  function update(next) {
    profile = next;
    if (document.activeElement !== name) name.value = profile.team.name;
    const mate = RIVALS.find(r => r.id === profile.team.teammate);
    const active = RIVALS.find(r => r.id === profile.rivalry.active);
    element('active-rival').textContent = active ? active.name + ' / ' + RIVAL_CHALLENGES[profile.rivalry.records[active.id].stage].name : 'Choose a rivalry challenge';
    element('active-teammate').textContent = mate ? profile.team.name + ' / ' + mate.name : 'Recruit T. Wynn for free';
    element('team-release').disabled = !mate;
    rivalCards.forEach((card, i) => {
      const driver = RIVALS[i], record = profile.rivalry.records[driver.id], challenge = RIVAL_CHALLENGES[record.stage];
      const isActive = profile.rivalry.active === driver.id, isMate = mate?.id === driver.id;
      card.dataset.fitted = String(isActive);
      card.querySelector('.rival-record').textContent = record.wins + ' W / ' + record.losses + ' L / ' + record.streak + ' win streak';
      card.querySelector('h4').textContent = challenge ? (record.stage + 1) + '/3 / ' + challenge.name : 'RIVALRY MASTERED';
      card.querySelector('p').textContent = challenge ? challenge.detail : 'All three challenges completed. Head-to-head results continue to count.';
      const bar = card.querySelector('progress'); bar.max = challenge?.target ?? 1; bar.value = challenge ? record.progress : 1; bar.setAttribute('aria-label', driver.name + ' challenge progress');
      card.querySelector('small').textContent = isMate ? 'YOUR TEAMMATE / switch teammate to challenge' : challenge ? record.progress + '/' + challenge.target + ' / ' + formatCredits(challenge.credits) + ' / ' + (isActive ? 'ACTIVE' : 'AVAILABLE') : 'ALL REWARDS PAID / Best streak ' + record.bestStreak;
      const button = card.querySelector('button'); button.disabled = !challenge || isMate; button.textContent = isMate ? 'TEAMMATE' : !challenge ? 'COMPLETED' : isActive ? 'PAUSE CHALLENGE' : 'ACCEPT CHALLENGE';
    });
    for (const { driver, card } of teammateCards) {
      const signed = profile.team.recruits.includes(driver.id), selected = mate?.id === driver.id;
      card.dataset.fitted = String(selected);
      card.querySelector('p').textContent = selected ? 'Racing in your colors in Career. Both finishing positions add to your team score.' : 'Keeps their driving style and engine. Recruitment applies to Career features; other modes stay solo.';
      card.querySelector('strong').textContent = signed ? 'SIGNED / FREE TO SELECT' : driver.fee ? formatCredits(driver.fee) + ' SIGNING FEE' : 'FREE RECRUIT';
      card.querySelector('small').textContent = selected ? 'ACTIVE TEAMMATE' : signed ? 'ON YOUR ROSTER' : profile.credits < driver.fee ? 'Need ' + formatCredits(driver.fee - profile.credits) + ' more' : 'One-time fee / no per-race wages';
      const button = card.querySelector('button'); button.disabled = selected || !signed && profile.credits < driver.fee; button.textContent = selected ? 'RACING WITH YOU' : signed ? 'SELECT TEAMMATE' : driver.fee ? 'RECRUIT / ' + formatCredits(driver.fee) : 'RECRUIT FREE';
    }
    updateBoard();
  }
  return { update };
}
