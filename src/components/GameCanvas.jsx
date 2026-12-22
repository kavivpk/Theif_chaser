import { memo, useEffect, useRef } from 'react';
import { GameEngine } from '../game/GameEngine.js';

export const GameCanvas = memo(function GameCanvas({
  onEngineReady,
  onModeChange,
  onDistanceChange,
  onCoinsChange,
  onDiamondsChange,
  onWalletChange,
  onPlayerHealthChange,
  onThiefHealthChange,
  onThiefInfoChange,
  onRadarUpdate,
  onHeldItemChange,
  onBestScoreChange,
  onSettingsChange,
  onHealToast,
  onDiamondToast,
  onThiefCaught,
  onAllThievesCaught,
  onGameOver,
  onRevive,
  onRestart,
  engineRef,
}) {
  const containerRef = useRef(null);
  const callbacksRef = useRef({
    onEngineReady,
    onModeChange,
    onDistanceChange,
    onCoinsChange,
    onDiamondsChange,
    onWalletChange,
    onPlayerHealthChange,
    onThiefHealthChange,
    onThiefInfoChange,
    onRadarUpdate,
    onHeldItemChange,
    onBestScoreChange,
    onSettingsChange,
    onHealToast,
    onDiamondToast,
    onThiefCaught,
    onAllThievesCaught,
    onGameOver,
    onRevive,
    onRestart,
  });

  useEffect(() => {
    callbacksRef.current = {
      onEngineReady,
      onModeChange,
      onDistanceChange,
      onCoinsChange,
      onDiamondsChange,
      onWalletChange,
      onPlayerHealthChange,
      onThiefHealthChange,
      onThiefInfoChange,
      onRadarUpdate,
      onHeldItemChange,
      onBestScoreChange,
      onSettingsChange,
      onHealToast,
      onDiamondToast,
      onThiefCaught,
      onAllThievesCaught,
      onGameOver,
      onRevive,
      onRestart,
    };
  }, [
    onEngineReady,
    onModeChange,
    onDistanceChange,
    onCoinsChange,
    onDiamondsChange,
    onWalletChange,
    onPlayerHealthChange,
    onThiefHealthChange,
    onThiefInfoChange,
    onRadarUpdate,
    onHeldItemChange,
    onBestScoreChange,
    onSettingsChange,
    onHealToast,
    onDiamondToast,
    onThiefCaught,
    onAllThievesCaught,
    onGameOver,
    onRevive,
    onRestart,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const engine = new GameEngine(container, {
      onModeChange: (mode) => callbacksRef.current.onModeChange?.(mode),
      onDistanceChange: (meters) => callbacksRef.current.onDistanceChange?.(meters),
      onCoinsChange: (coins) => callbacksRef.current.onCoinsChange?.(coins),
      onDiamondsChange: (diamonds) => callbacksRef.current.onDiamondsChange?.(diamonds),
      onWalletChange: (wallet) => callbacksRef.current.onWalletChange?.(wallet),
      onPlayerHealthChange: (hp) => callbacksRef.current.onPlayerHealthChange?.(hp),
      onThiefHealthChange: (hp) => callbacksRef.current.onThiefHealthChange?.(hp),
      onThiefInfoChange: (info) => callbacksRef.current.onThiefInfoChange?.(info),
      onRadarUpdate: (snapshot) => callbacksRef.current.onRadarUpdate?.(snapshot),
      onHeldItemChange: (item) => callbacksRef.current.onHeldItemChange?.(item),
      onBestScoreChange: (score) => callbacksRef.current.onBestScoreChange?.(score),
      onSettingsChange: (s) => callbacksRef.current.onSettingsChange?.(s),
      onHealToast: (amount, name) => callbacksRef.current.onHealToast?.(amount, name),
      onDiamondToast: (amount) => callbacksRef.current.onDiamondToast?.(amount),
      onThiefCaught: (count, name, meta) =>
        callbacksRef.current.onThiefCaught?.(count, name, meta),
      onAllThievesCaught: (stats) => callbacksRef.current.onAllThievesCaught?.(stats),
      onGameOver: (stats) => callbacksRef.current.onGameOver?.(stats),
      onRevive: (wallet) => callbacksRef.current.onRevive?.(wallet),
      onRestart: () => callbacksRef.current.onRestart?.(),
    });

    if (engineRef) {
      engineRef.current = engine;
    }

    engine.start();
    callbacksRef.current.onEngineReady?.();

    return () => {
      engine.dispose();
      if (engineRef) {
        engineRef.current = null;
      }
    };
  }, [engineRef]);

  return <div ref={containerRef} className="game-canvas-container" />;
});
