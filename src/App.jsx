import { useCallback, useEffect, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas.jsx';
import { MainMenu } from './components/MainMenu.jsx';
import { HudOverlay } from './components/HudOverlay.jsx';
import { PauseModal } from './components/PauseModal.jsx';
import { HowToPlayModal } from './components/HowToPlayModal.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import { GameOverModal } from './components/GameOverModal.jsx';
import { VictoryModal } from './components/VictoryModal.jsx';
import { DEFAULT_SETTINGS } from './game/systems/SettingsManager.js';
import { THIEF_ROSTER } from './game/entities/ThiefCatalog.js';
import './App.css';

const INITIAL_THIEF = THIEF_ROSTER[0];

export function App() {
  const [mode, setMode] = useState('menu');
  const [menuSubScreen, setMenuSubScreen] = useState(null); // null | 'howto' | 'settings'
  const [distance, setDistance] = useState(0);
  const [coins, setCoins] = useState(0);
  const [diamonds, setDiamonds] = useState(0);
  const [wallet, setWallet] = useState({ coins: 0, diamonds: 0 });
  const [playerHealth, setPlayerHealth] = useState(100);
  const [thiefHealth, setThiefHealth] = useState(INITIAL_THIEF.maxHealth);
  const [thiefInfo, setThiefInfo] = useState({
    number: 1,
    total: 10,
    name: INITIAL_THIEF.name,
    maxHealth: INITIAL_THIEF.maxHealth,
    currentHealth: INITIAL_THIEF.maxHealth,
    isEndless: false,
    accentHex: '#f8fafc',
    hatHex: '#111827',
  });
  const [radar, setRadar] = useState(null);
  const [heldItem, setHeldItem] = useState(null);
  const [bestScore, setBestScore] = useState(0);
  const [settings, setSettings] = useState({ ...DEFAULT_SETTINGS });
  const [healNotice, setHealNotice] = useState(null);
  const [diamondNotice, setDiamondNotice] = useState(null);
  const [caughtNotice, setCaughtNotice] = useState(null);
  const [gameOverStats, setGameOverStats] = useState(null);
  const [victoryStats, setVictoryStats] = useState(null);

  const [engineReady, setEngineReady] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(35);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const engineRef = useRef(null);
  const toastTimersRef = useRef({ heal: null, diamond: null, caught: null });

  const handleEngineReady = useCallback(() => {
    setEngineReady(true);
  }, []);

  const handlePlay = useCallback(() => {
    setMenuSubScreen(null);
    setGameOverStats(null);
    setVictoryStats(null);
    engineRef.current?.startGame();
  }, []);

  const handleOpenHowToPlay = useCallback(() => {
    engineRef.current?.playButtonSound();
    setMenuSubScreen('howto');
  }, []);

  const handleOpenSettings = useCallback(() => {
    engineRef.current?.playButtonSound();
    setMenuSubScreen('settings');
  }, []);

  const handleCloseSubScreen = useCallback(() => {
    engineRef.current?.playButtonSound();
    setMenuSubScreen(null);
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.playButtonSound();
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.playButtonSound();
    engineRef.current?.resumeGame();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.playButtonSound();
    setGameOverStats(null);
    setVictoryStats(null);
    engineRef.current?.restart();
  }, []);

  const handleMainMenu = useCallback(() => {
    engineRef.current?.playButtonSound();
    setGameOverStats(null);
    setVictoryStats(null);
    setMenuSubScreen(null);
    engineRef.current?.returnToMenu();
  }, []);

  const handleToggleSound = useCallback(() => {
    engineRef.current?.playButtonSound();
    engineRef.current?.toggleMute();
  }, []);

  const handleUpdateSettings = useCallback((partial) => {
    engineRef.current?.applySettings(partial);
  }, []);

  const handleResetBestScore = useCallback(() => {
    engineRef.current?.playButtonSound();
    engineRef.current?.resetBestScore();
  }, []);

  const handleContinueWithDiamond = useCallback(() => {
    engineRef.current?.playButtonSound();
    if (engineRef.current?.reviveWithDiamond()) {
      setGameOverStats(null);
    }
  }, []);

  const handleEngineRevive = useCallback(() => {
    setGameOverStats(null);
  }, []);

  const handleContinueEndless = useCallback(() => {
    engineRef.current?.playButtonSound();
    setVictoryStats(null);
    engineRef.current?.continueEndlessMode();
  }, []);

  const handleHealToast = useCallback((amount) => {
    if (toastTimersRef.current.heal) clearTimeout(toastTimersRef.current.heal);
    setHealNotice({ amount, key: Date.now() });
    toastTimersRef.current.heal = setTimeout(() => {
      setHealNotice(null);
    }, 1150);
  }, []);

  const handleDiamondToast = useCallback((amount = 1) => {
    if (toastTimersRef.current.diamond) clearTimeout(toastTimersRef.current.diamond);
    setDiamondNotice({ amount, key: Date.now() });
    toastTimersRef.current.diamond = setTimeout(() => {
      setDiamondNotice(null);
    }, 1450);
  }, []);

  const handleThiefCaught = useCallback((count, name, meta = null) => {
    if (toastTimersRef.current.caught) clearTimeout(toastTimersRef.current.caught);
    setCaughtNotice({
      count,
      name,
      caughtNumber: meta?.caughtNumber ?? count,
      nextNumber: meta?.nextNumber ?? null,
      nextName: meta?.nextName ?? null,
      total: meta?.total ?? 10,
      key: Date.now(),
    });
    toastTimersRef.current.caught = setTimeout(() => {
      setCaughtNotice(null);
    }, 2200);
  }, []);

  const handleEngineRestart = useCallback(() => {
    setGameOverStats(null);
    setVictoryStats(null);
    setHealNotice(null);
    setDiamondNotice(null);
    setCaughtNotice(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimersRef.current.heal) clearTimeout(toastTimersRef.current.heal);
      if (toastTimersRef.current.diamond) clearTimeout(toastTimersRef.current.diamond);
      if (toastTimersRef.current.caught) clearTimeout(toastTimersRef.current.caught);
    };
  }, []);

  // Fast, snappy initial loading transition without artificial delays
  useEffect(() => {
    if (!engineReady) return undefined;
    setLoadingProgress(100);
    const doneTimer = setTimeout(() => setIsLoaded(true), 220);
    return () => clearTimeout(doneTimer);
  }, [engineReady]);

  // Show brief control hint at the start of a chase
  useEffect(() => {
    if (mode !== 'playing') {
      setShowHint(false);
      return undefined;
    }
    setShowHint(true);
    const hintTimer = setTimeout(() => setShowHint(false), 4800);
    return () => clearTimeout(hintTimer);
  }, [mode]);

  const statusText =
    loadingProgress < 100 ? 'Building cartoon city streets...' : 'Ready!';

  const showHud = isLoaded && (mode === 'playing' || mode === 'paused');

  return (
    <main className="game-root">
      <GameCanvas
        onEngineReady={handleEngineReady}
        onModeChange={setMode}
        onDistanceChange={setDistance}
        onCoinsChange={setCoins}
        onDiamondsChange={setDiamonds}
        onWalletChange={setWallet}
        onPlayerHealthChange={setPlayerHealth}
        onThiefHealthChange={setThiefHealth}
        onThiefInfoChange={setThiefInfo}
        onRadarUpdate={setRadar}
        onHeldItemChange={setHeldItem}
        onBestScoreChange={setBestScore}
        onSettingsChange={setSettings}
        onHealToast={handleHealToast}
        onDiamondToast={handleDiamondToast}
        onThiefCaught={handleThiefCaught}
        onAllThievesCaught={setVictoryStats}
        onGameOver={setGameOverStats}
        onRevive={handleEngineRevive}
        onRestart={handleEngineRestart}
        engineRef={engineRef}
      />

      {isLoaded && mode === 'menu' && menuSubScreen === null && (
        <MainMenu
          bestScore={bestScore}
          wallet={wallet}
          onPlay={handlePlay}
          onHowToPlay={handleOpenHowToPlay}
          onSettings={handleOpenSettings}
        />
      )}

      {menuSubScreen === 'howto' && (
        <HowToPlayModal onClose={handleCloseSubScreen} />
      )}

      {menuSubScreen === 'settings' && (
        <SettingsModal
          settings={settings}
          bestScore={bestScore}
          onUpdateSettings={handleUpdateSettings}
          onResetBestScore={handleResetBestScore}
          onClose={handleCloseSubScreen}
        />
      )}

      <HudOverlay
        distance={distance}
        coins={coins}
        diamonds={diamonds}
        playerHealth={playerHealth}
        thiefHealth={thiefHealth}
        thiefInfo={thiefInfo}
        radar={radar}
        heldItem={heldItem}
        healNotice={healNotice}
        diamondNotice={diamondNotice}
        caughtNotice={caughtNotice}
        onPause={handlePause}
        visible={showHud}
        showHint={showHint}
      />

      {mode === 'paused' && (
        <PauseModal
          isMuted={settings.muted}
          onResume={handleResume}
          onRestart={handleRestart}
          onToggleSound={handleToggleSound}
          onMainMenu={handleMainMenu}
        />
      )}

      <VictoryModal
        stats={victoryStats}
        onContinueEndless={handleContinueEndless}
        onRestart={handleRestart}
        onMainMenu={handleMainMenu}
      />

      <GameOverModal
        stats={gameOverStats}
        diamondsAvailable={wallet.diamonds}
        onContinueWithDiamond={handleContinueWithDiamond}
        onRestart={handleRestart}
        onMainMenu={handleMainMenu}
      />

      <LoadingScreen
        progress={loadingProgress}
        statusText={statusText}
        isDone={isLoaded}
      />
    </main>
  );
}

export default App;
