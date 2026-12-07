import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { AchievementDef } from '../achievements';
import { getLocale, pickText } from '../i18n';
import { localizedAchievement } from '../i18n-curriculum';
import { setAchievementUnlockHandler } from '../progress-store';
import { CartographicSealSvg } from './CartographicSealSvg';

type QueueItem = {
  key: string;
  badge: AchievementDef;
};

/**
 * Tiered achievement unlock celebration presenter:
 * - `ceremony` (major milestones & secret curiosities): brief centered cartographic seal stamp ceremony
 *   (click anywhere to dismiss early, auto-closes in 2.4s) followed by bottom-right archive card.
 * - `card` (standard milestones / experiments / custom): sleek bottom-right archival stamp card queue.
 */
export function AchievementUnlockPresenter() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [ceremonyItem, setCeremonyItem] = useState<QueueItem | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    setAchievementUnlockHandler((badge) => {
      const item: QueueItem = { key: `${badge.id}-${Date.now()}-${Math.random()}`, badge };
      setQueue((prev) => [...prev, item]);
    });
    return () => setAchievementUnlockHandler(null);
  }, []);

  const active = queue[0] ?? null;

  useEffect(() => {
    if (!active) return;
    if (active.badge.celebration === 'ceremony' && !reduced) {
      setCeremonyItem(active);
      const ceremonyTimer = window.setTimeout(() => {
        setCeremonyItem((curr) => (curr?.key === active.key ? null : curr));
      }, 2200);
      const cardTimer = window.setTimeout(() => {
        setQueue((prev) => prev.slice(1));
      }, 5400);
      return () => {
        window.clearTimeout(ceremonyTimer);
        window.clearTimeout(cardTimer);
      };
    }

    const cardTimer = window.setTimeout(() => {
      setQueue((prev) => prev.slice(1));
    }, 4400);
    return () => window.clearTimeout(cardTimer);
  }, [active, reduced]);

  const locale = getLocale();
  const dismissActive = () => {
    setCeremonyItem(null);
    setQueue((prev) => prev.slice(1));
  };

  return (
    <>
      <AnimatePresence>
        {ceremonyItem ? (
          <motion.div
            key={`ceremony-${ceremonyItem.key}`}
            className="stamp-ceremony-overlay"
            role="status"
            aria-live="polite"
            onClick={() => setCeremonyItem(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
          >
            <motion.div
              className="stamp-ceremony-card"
              initial={{ scale: 1.28, opacity: 0, rotate: -6 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            >
              <div className="stamp-ceremony-eyebrow">
                {ceremonyItem.badge.visibility === 'secret'
                  ? pickText(locale, '隐藏检定印章已解密', 'SECRET SEAL DECODED')
                  : pickText(locale, '里程碑检定完成', 'MILESTONE VERIFIED')}
              </div>
              <motion.div
                className="stamp-ceremony-seal"
                initial={{ scale: 1.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.08 }}
              >
                <CartographicSealSvg
                  icon={ceremonyItem.badge.icon}
                  code={ceremonyItem.badge.stampCode}
                  unlocked
                  size={104}
                />
              </motion.div>
              <div className="stamp-ceremony-title">
                {localizedAchievement(ceremonyItem.badge, locale).title}
              </div>
              <p className="stamp-ceremony-desc">
                {localizedAchievement(ceremonyItem.badge, locale).description}
              </p>
              <div className="stamp-ceremony-hint">
                {pickText(locale, '点击任意处继续', 'Click anywhere to continue')}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="stamp-toast-dock" aria-live="polite" aria-atomic="true">
        <AnimatePresence mode="wait">
          {active && ceremonyItem?.key !== active.key ? (
            <motion.div
              key={active.key}
              className={`stamp-toast-card${active.badge.visibility === 'secret' ? ' is-secret' : ''}`}
              initial={reduced ? { opacity: 1 } : { x: 48, opacity: 0, scale: 0.96 }}
              animate={{ x: 0, opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { x: 36, opacity: 0, scale: 0.97 }}
              transition={reduced ? { duration: 0.1 } : { type: 'spring', stiffness: 420, damping: 32 }}
            >
              <div className="stamp-toast-seal">
                <CartographicSealSvg
                  icon={active.badge.icon}
                  code={active.badge.stampCode}
                  unlocked
                  size={54}
                />
              </div>
              <div className="stamp-toast-body">
                <div className="stamp-toast-eyebrow">
                  {active.badge.visibility === 'secret'
                    ? pickText(locale, '隐藏印章解锁', 'SECRET SEAL UNLOCKED')
                    : pickText(locale, '测绘检定通过', 'STAMP VERIFIED')}
                  <span>· {active.badge.stampCode}</span>
                </div>
                <strong>{localizedAchievement(active.badge, locale).title}</strong>
                <p>{localizedAchievement(active.badge, locale).description}</p>
              </div>
              <button
                type="button"
                className="stamp-toast-close"
                aria-label={pickText(locale, '关闭通知', 'Dismiss notification')}
                onClick={dismissActive}
              >
                ×
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </>
  );
}
