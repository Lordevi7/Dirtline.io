import { DAILY_REWARDS, dailyRewardState } from './daily-rewards.js';
import { GRAPHICS } from './graphics.js';
import { element } from './hud.js';
import { formatCredits } from './profile.js';

const rewardArt = (reward) => reward.type === 'paint'
  ? `<span class="reward-paint" style="--reward-color:${reward.color}" aria-hidden="true"></span>`
  : reward.type === 'tyre' ? '<span class="reward-tyre" aria-hidden="true"></span>'
    : '<span class="reward-credits" aria-hidden="true">DC</span>';

export function createGarageExtras(actions) {
  const settings = element('settings-dialog');
  const daily = element('daily-dialog');
  const dailyOpen = element('daily-open');
  const claimButton = element('daily-claim');
  const status = element('daily-status');
  let profile;
  let dateKey;
  const cards = DAILY_REWARDS.map((reward, index) => {
    const card = document.createElement('li');
    card.innerHTML = `<span class="reward-day">DAY ${String(index + 1).padStart(2, '0')}</span>${rewardArt(reward)}<strong>${reward.name}</strong><small></small>`;
    element('daily-reward-grid').append(card);
    return card;
  });

  function openDaily() {
    actions.refreshDaily();
    if (!daily.open) daily.showModal();
  }
  element('settings-open').addEventListener('click', () => settings.showModal());
  dailyOpen.addEventListener('click', openDaily);
  for (const button of document.querySelectorAll('[data-open-daily]')) button.addEventListener('click', openDaily);
  for (const dialog of [daily, settings]) {
    for (const button of dialog.querySelectorAll('[data-close-dialog]')) button.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  }
  for (const radio of settings.querySelectorAll('[name="graphics-quality"]')) {
    radio.addEventListener('change', () => {
      if (radio.checked) actions.graphics(radio.value);
    });
  }
  claimButton.addEventListener('click', () => {
    const reward = actions.claim();
    if (!reward) { status.textContent = 'Today’s reward has already been claimed. Come back tomorrow.'; return; }
    status.textContent = reward.duplicate ? `${reward.name} already owned. ${formatCredits(reward.credits)} added instead.`
      : reward.type === 'credits' ? `${formatCredits(reward.credits)} added to your wallet.`
        : `${reward.name} unlocked! Equip it in Upgrades.`;
  });

  return {
    openDaily,
    graphics(quality, saved = true) {
      for (const radio of settings.querySelectorAll('[name="graphics-quality"]')) radio.checked = radio.value === quality;
      element('graphics-notice').textContent = `${GRAPHICS[quality].name} graphics · 60 FPS limit${saved ? ' · Saved' : ' · This session only'}`;
    },
    update(next) {
      profile = next;
      const state = dailyRewardState(profile);
      if (!state) return;
      if (dateKey !== profile.dailyRewards.lastSeenDay) status.textContent = '';
      dateKey = profile.dailyRewards.lastSeenDay;
      dailyOpen.querySelector('.reward-dot').hidden = !state.available;
      dailyOpen.setAttribute('aria-label', state.available ? 'Daily rewards: today’s reward is ready' : 'Daily rewards: claimed today');
      dailyOpen.dataset.available = String(state.available);
      element('daily-today').textContent = `DAY ${String(state.index + 1).padStart(2, '0')} / CYCLE ${state.cycle}`;
      cards.forEach((card, index) => {
        const reward = DAILY_REWARDS[index], rewardStatus = state.statuses[index];
        const duplicate = reward.type === 'paint' ? profile.unlockedPaints.includes(reward.palette)
          : reward.type === 'tyre' && profile.unlockedTyres.includes(reward.tyre);
        card.dataset.status = rewardStatus;
        card.setAttribute('aria-current', index === state.index ? 'date' : 'false');
        card.querySelector('small').textContent = rewardStatus === 'today' ? 'CLAIM TODAY' : rewardStatus.toUpperCase();
        card.querySelector('strong').textContent = duplicate && rewardStatus !== 'claimed' ? `${formatCredits(reward.duplicate)}` : reward.name;
        card.title = duplicate ? `${reward.name} owned · ${formatCredits(reward.duplicate)} instead` : reward.name;
      });
      claimButton.disabled = !state.available;
      const reward = state.reward;
      const duplicate = reward.type === 'paint' ? profile.unlockedPaints.includes(reward.palette)
        : reward.type === 'tyre' && profile.unlockedTyres.includes(reward.tyre);
      claimButton.textContent = state.available ? `CLAIM ${duplicate ? formatCredits(reward.duplicate) : reward.name.toUpperCase()}` : 'CLAIMED TODAY';
      if (!state.available && !status.textContent) status.textContent = 'Reward saved. The next reward arrives at local midnight.';
    },
  };
}
