import { RIVALS, RIVAL_CHALLENGES } from './rivalry.js';
import { element } from './hud.js';
import { formatCredits } from './profile.js';

export function createRivalryDesk(actions) {
  const status = element('career-office-status');
  let profile;
  const cards = RIVALS.map(driver => {
    const card = document.createElement('article');
    card.className = 'driver-card';
    card.dataset.rival = driver.id;
    card.innerHTML = '<div class="rival-driver"><span class="rival-avatar" aria-hidden="true"></span><div><h3></h3><span></span></div></div><strong class="rival-record"></strong><h4></h4><p></p><progress></progress><small></small><button type="button"></button>';
    card.querySelector('.rival-avatar').style.setProperty('--rival-color', driver.color);
    card.querySelector('h3').textContent = driver.name;
    card.querySelector('.rival-driver div > span').textContent = driver.style;
    card.querySelector('button').addEventListener('click', () => {
      const active = profile.rivalry.active === driver.id;
      if (actions.rivalry(active ? null : driver.id)) status.textContent = active ? 'Challenge paused. Progress saved.' : `${driver.name} challenged. Your next completed solo race counts.`;
    });
    element('rival-cards').append(card);
    return { driver, card };
  });
  function update(next) {
    profile = next;
    const active = RIVALS.find(driver => driver.id === profile.rivalry.active);
    element('active-rival').textContent = active ? `${active.name} / ${RIVAL_CHALLENGES[profile.rivalry.records[active.id].stage].name}` : 'Challenge a recurring opponent';
    cards.forEach(({ driver, card }) => {
      const record = profile.rivalry.records[driver.id], challenge = RIVAL_CHALLENGES[record.stage];
      const isActive = profile.rivalry.active === driver.id;
      card.dataset.fitted = String(isActive);
      card.querySelector('.rival-record').textContent = `${record.wins} W / ${record.losses} L / ${record.streak} win streak`;
      card.querySelector('h4').textContent = challenge ? `${record.stage + 1}/3 / ${challenge.name}` : 'RIVALRY MASTERED';
      card.querySelector('p').textContent = challenge ? challenge.detail : 'All three challenges completed. Head-to-head results continue to count.';
      const bar = card.querySelector('progress');
      bar.max = challenge?.target ?? 1; bar.value = challenge ? record.progress : 1;
      bar.setAttribute('aria-label', `${driver.name} challenge progress`);
      card.querySelector('small').textContent = challenge ? `${record.progress}/${challenge.target} / ${formatCredits(challenge.credits)} / ${isActive ? 'ACTIVE' : 'AVAILABLE'}` : `ALL REWARDS PAID / Best streak ${record.bestStreak}`;
      const button = card.querySelector('button');
      button.disabled = !challenge;
      button.textContent = !challenge ? 'COMPLETED' : isActive ? 'PAUSE CHALLENGE' : 'ACCEPT CHALLENGE';
    });
  }
  return { update };
}
