import Peer from 'peerjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'west-lothian-cup-room-';

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function parseRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const room = sanitizeRoomCode(params.get('room') || '');
    return room.length === 4 ? room : '';
  } catch (_) {
    return '';
  }
}

export function buildInviteUrl(code) {
  const clean = sanitizeRoomCode(code);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?room=${clean}`;
}

/**
 * Host-authoritative PeerJS Family Room Manager.
 * Runs 100% statically on GitHub Pages with zero backend or API keys.
 */
export function createNetManager(callbacks = {}) {
  let peer = null;
  let myProfile = {};
  let role = 'offline'; // 'offline' | 'host' | 'guest'
  let roomCode = '';
  let localPlayerId = 'p_local';
  let hostConn = null;
  const guestConns = new Map(); // peerId -> DataConnection
  const guestStates = new Map(); // playerId -> latest client state packet
  let players = []; // [{ id, peerId, name, color, hat, scarf, skin, isHost }]
  let selectedTrackId = 'toyshop';
  let selectedMode = 'single'; // 'single' | 'gp'
  let lastSendAt = 0;
  let raceActiveInRoom = false;
  let activeRaceId = '';
  let lastGuestSeq = new Map(); // playerId -> last consumed item/roulette seq
  let localActionSeq = 0;
  let disconnectTimers = new Map(); // playerId -> timeoutId (10s reconnect window)

  function emitStatus(text, isError = false) {
    if (callbacks.onStatus) callbacks.onStatus(text, isError);
  }

  function emitLobbyUpdate() {
    if (callbacks.onLobbyUpdate) {
      callbacks.onLobbyUpdate({
        role,
        roomCode,
        localPlayerId,
        players: [...players],
        trackId: selectedTrackId,
        mode: selectedMode,
      });
    }
  }

  function leaveRoom() {
    guestConns.forEach((conn) => {
      try {
        conn.close();
      } catch (_) {}
    });
    guestConns.clear();
    guestStates.clear();
    lastGuestSeq.clear();
    disconnectTimers.forEach((tid) => clearTimeout(tid));
    disconnectTimers.clear();
    raceActiveInRoom = false;
    activeRaceId = '';

    if (hostConn) {
      // Clear the reference first: closing fires 'close', which must not look like the host quitting
      const conn = hostConn;
      hostConn = null;
      try {
        conn.close();
      } catch (_) {}
    }

    if (peer) {
      try {
        peer.destroy();
      } catch (_) {}
      peer = null;
    }

    role = 'offline';
    roomCode = '';
    players = [];
    emitLobbyUpdate();
  }

  function broadcast(msg) {
    guestConns.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch (_) {}
      }
    });
  }

  function hostRoom(profile, trackId = 'toyshop', mode = 'single') {
    leaveRoom();
    role = 'host';
    roomCode = generateRoomCode();
    localPlayerId = 'host_1';
    selectedTrackId = trackId;
    selectedMode = mode;

    players = [
      {
        id: localPlayerId,
        peerId: PEER_PREFIX + roomCode,
        name: profile.name,
        cast: profile.cast,
        color: profile.color,
        hat: profile.hat,
        scarf: profile.scarf,
        skin: profile.skin,
        isHost: true,
      },
    ];

    emitStatus(`Opening room ${roomCode}...`);
    emitLobbyUpdate();

    try {
      peer = new Peer(PEER_PREFIX + roomCode, { debug: 0 });
    } catch (err) {
      emitStatus('Could not initialize PeerJS connection.', true);
      return roomCode;
    }

    peer.on('open', () => {
      emitStatus(`Room ${roomCode} live! Share the link or code with family.`);
      emitLobbyUpdate();
    });

    peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (raceActiveInRoom) {
          conn.send({ type: 'race_in_progress' });
          setTimeout(() => conn.close(), 150);
          return;
        }
        if (players.length >= 8) {
          conn.send({ type: 'room_full' });
          setTimeout(() => conn.close(), 150);
          return;
        }
        guestConns.set(conn.peer, conn);
      });

      conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;
        handleHostMessage(conn, data);
      });

      conn.on('close', () => {
        guestConns.delete(conn.peer);
        const removed = players.find((p) => p.peerId === conn.peer);
        if (removed && raceActiveInRoom) {
          // Section 12: 10s reconnection window; CPU holds seat during active race!
          removed.disconnected = true;
          if (callbacks.onGuestDisconnected) callbacks.onGuestDisconnected(removed.id);
          const tid = setTimeout(() => {
            disconnectTimers.delete(removed.id);
            guestStates.delete(removed.id);
          }, 10000);
          disconnectTimers.set(removed.id, tid);
        } else if (removed) {
          guestStates.delete(removed.id);
          players = players.filter((p) => p.peerId !== conn.peer);
          broadcastLobbyState();
          emitLobbyUpdate();
        }
      });
    });

    // Back from sending the invite: get listed again straight away
    const hosting = peer;
    document.addEventListener('visibilitychange', function wake() {
      if (hosting !== peer) document.removeEventListener('visibilitychange', wake);
      else if (!document.hidden && hosting.disconnected && !hosting.destroyed) hosting.reconnect();
    });

    // Losing the matchmaking server only blocks new joiners, so quietly get back on it
    peer.on('disconnected', () => {
      const p = peer;
      setTimeout(() => {
        if (p && p === peer && !p.destroyed && p.disconnected) {
          try {
            p.reconnect();
          } catch (_) {}
        }
      }, 1500);
    });

    peer.on('error', (err) => {
      if (err?.type === 'unavailable-id') {
        emitStatus('Room code busy — try tapping Host Room again.', true);
      } else {
        emitStatus(`Connection notice: ${err?.type || 'network error'}`, true);
      }
    });

    return roomCode;
  }

  function handleHostMessage(conn, msg) {
    if (msg.type === 'hello') {
      const existing = players.find((p) => p.peerId === conn.peer);
      const pid = existing ? existing.id : `guest_${players.length + 1}_${Date.now().toString(36).slice(-3)}`;
      // No two people get to be the same racer
      const seat = callbacks.seatPlayer?.(msg.profile || {}, players.filter((p) => p !== existing));
      if (seat) Object.assign((msg.profile ||= {}), seat.look);
      const entry = {
        id: pid,
        peerId: conn.peer,
        name: String(msg.profile?.name || 'Guest').slice(0, 12),
        cast: msg.profile?.cast,
        color: msg.profile?.color || '#38bdf8',
        hat: msg.profile?.hat || 'own',
        scarf: msg.profile?.scarf || '#fbbf24',
        skin: msg.profile?.skin || '#fbd3b6',
        isHost: false,
      };
      if (existing) {
        Object.assign(existing, entry);
      } else if (players.length < 8) {
        players.push(entry);
      }
      conn.send({ type: 'welcome', playerId: pid, note: seat?.note || '' });
      broadcastLobbyState();
      emitLobbyUpdate();
    } else if (msg.type === 'load_ack' && msg.playerId) {
      if (callbacks.onLoadAck) callbacks.onLoadAck(msg.playerId, msg.raceId);
    } else if (msg.type === 'client_state' && msg.playerId) {
      // Ignore leftovers from the previous race, and anyone speaking for another player
      if (msg.raceId !== activeRaceId) return;
      if (players.find((p) => p.peerId === conn.peer)?.id !== msg.playerId) return;
      msg.receivedAt = performance.now();
      guestStates.set(msg.playerId, msg);
      const seq = msg.actionSeq || 0;
      const prevSeq = lastGuestSeq.get(msg.playerId) || 0;
      // Deduplicate item/roulette action requests!
      if ((msg.stopRoulette || msg.itemUse) && seq > prevSeq) {
        lastGuestSeq.set(msg.playerId, seq);
        if (msg.stopRoulette && callbacks.onRemoteStopRoulette) {
          callbacks.onRemoteStopRoulette(msg.playerId);
        }
        if (msg.itemUse && callbacks.onRemoteItemUse) {
          callbacks.onRemoteItemUse(msg.playerId);
        }
      }
    }
  }

  function broadcastLobbyState() {
    if (role !== 'host') return;
    broadcast({
      type: 'lobby_state',
      roomCode,
      players,
      trackId: selectedTrackId,
      mode: selectedMode,
    });
  }

  function setHostConfig(trackId, mode) {
    if (role !== 'host') return;
    selectedTrackId = trackId;
    selectedMode = mode;
    broadcastLobbyState();
    emitLobbyUpdate();
  }

  function joinRoom(rawCode, profile) {
    const clean = sanitizeRoomCode(rawCode);
    if (clean.length !== 4) {
      emitStatus('Enter a 4-letter room code.', true);
      return false;
    }

    leaveRoom();
    myProfile = { ...profile };
    role = 'guest';
    roomCode = clean;
    emitStatus(`Joining room ${clean}...`);
    emitLobbyUpdate();

    try {
      peer = new Peer(undefined, { debug: 0 });
    } catch (_) {
      emitStatus('Could not start PeerJS client.', true);
      return false;
    }

    const me = peer;
    let triesLeft = 20;
    let slowTimer = null;
    const knock = () => {
      if (me !== peer || me.destroyed) return;
      const conn = me.connect(PEER_PREFIX + clean, { reliable: true });
      hostConn = conn;
      clearTimeout(slowTimer);
      slowTimer = setTimeout(() => {
        if (me === peer && hostConn === conn && !conn.open) {
          emitStatus('Still trying... If it does not connect, put both phones on the same Wi-Fi.', true);
        }
      }, 12000);

      hostConn.on('open', () => {
        clearTimeout(slowTimer);
        emitStatus('');
        conn.send({ type: 'hello', profile: myProfile });
      });

      hostConn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;
        if (data.type === 'welcome') {
          localPlayerId = data.playerId;
          emitStatus(data.note || '');
          emitLobbyUpdate();
        } else if (data.type === 'lobby_state') {
          players = data.players || [];
          selectedTrackId = data.trackId || 'toyshop';
          selectedMode = data.mode || 'single';
          emitLobbyUpdate();
        } else if (data.type === 'room_full') {
          leaveRoom();
          emitStatus('That Family Room is already full (8/8).', true);
        } else if (data.type === 'race_in_progress') {
          // Hang on and knock again until they are done
          if (hostConn === conn) hostConn = null;
          conn.close();
          clearTimeout(slowTimer);
          emitStatus("They're mid-race! Stay here and you'll be let in when it finishes.");
          setTimeout(knock, 4000);
        } else if (data.type === 'race_start') {
          activeRaceId = data.raceId || '';
          if (hostConn?.open) {
            hostConn.send({ type: 'load_ack', playerId: localPlayerId, raceId: activeRaceId });
          }
          if (callbacks.onRaceStart) callbacks.onRaceStart(data);
        } else if (data.type === 'race_snapshot') {
          if (callbacks.onRaceSnapshot) callbacks.onRaceSnapshot(data);
        } else if (data.type === 'race_results') {
          if (callbacks.onRaceResults) callbacks.onRaceResults(data);
        } else if (data.type === 'show_podium') {
          if (callbacks.onShowPodium) callbacks.onShowPodium(data.standings);
        } else if (data.type === 'return_lobby') {
          if (callbacks.onReturnLobby) callbacks.onReturnLobby();
        }
      });

      hostConn.on('close', () => {
        if (hostConn !== conn) return;
        hostConn = null;
        emitStatus('Room closed by host.', true);
        role = 'offline';
        if (callbacks.onHostClosed) callbacks.onHostClosed();
        emitLobbyUpdate();
      });

      hostConn.on('error', () => {
        emitStatus(`Could not reach room ${clean}. Check the code!`, true);
      });
    };
    peer.on('open', knock);

    peer.on('error', (err) => {
      if (me !== peer) return;
      if (err?.type === 'peer-unavailable' && triesLeft > 0) {
        // The host's phone goes to sleep while they are in another app sending the invite
        triesLeft -= 1;
        emitStatus(`Looking for room ${clean}... The host needs the game open on their screen.`);
        setTimeout(knock, 2500);
      } else if (err?.type === 'peer-unavailable') {
        clearTimeout(slowTimer);
        leaveRoom();
        emitStatus(`Room ${clean} not found. Ask the host to check the code!`, true);
      } else {
        emitStatus(`Network error: ${err?.type || 'disconnected'}`, true);
      }
    });

    return true;
  }

  /** Swap racer without leaving the room. */
  function updateProfile(profile) {
    if (role === 'guest') {
      myProfile = { ...profile };
      if (hostConn?.open) hostConn.send({ type: 'hello', profile: myProfile });
    } else if (role === 'host') {
      const me = players.find((p) => p.isHost);
      if (me) Object.assign(me, callbacks.seatPlayer?.(profile, players.filter((p) => p !== me)).look || {});
      broadcastLobbyState();
      emitLobbyUpdate();
    }
  }

  function broadcastRaceStart(payload) {
    if (role !== 'host') return;
    raceActiveInRoom = true;
    activeRaceId = `${roomCode}_${Date.now().toString(36)}`;
    lastGuestSeq.clear();
    guestStates.clear();
    broadcast({ type: 'race_start', raceId: activeRaceId, seed: Math.floor(Math.random() * 1e6), ...payload });
  }

  /** Free the seats of anyone who dropped out during the race. */
  function dropDisconnectedPlayers() {
    const before = players.length;
    players = players.filter((p) => !p.disconnected);
    if (players.length !== before) broadcastLobbyState();
  }

  function broadcastRaceResults(payload) {
    if (role !== 'host') return;
    raceActiveInRoom = false;
    broadcast({ type: 'race_results', raceId: activeRaceId, ...payload });
    dropDisconnectedPlayers();
  }

  function broadcastReturnLobby() {
    if (role !== 'host') return;
    raceActiveInRoom = false;
    dropDisconnectedPlayers();
    broadcast({ type: 'return_lobby' });
  }

  function broadcastShowPodium(standings) {
    if (role !== 'host') return;
    broadcast({ type: 'show_podium', standings });
  }

  /**
   * 20Hz host authoritative snapshot broadcast.
   */
  function maybeSendHostSnapshot(nowMs, racers, itemManager, raceState) {
    if (role !== 'host' || guestConns.size === 0) return;
    if (nowMs - lastSendAt < 50) return; // 20Hz
    lastSendAt = nowMs;

    const compactRacers = racers.map((r) => ({
      id: r.id,
      t: Number(r.t.toFixed(5)),
      lat: Number(r.lat.toFixed(2)),
      speed: Number(r.speed.toFixed(2)),
      heading: Number(r.heading.toFixed(3)),
      hopY: Number((r.airY || r.hopY || 0).toFixed(2)),
      airY: Number((r.airY || 0).toFixed(2)),
      steer: Number(r.steerInput.toFixed(2)),
      drifting: r.drifting ? 1 : 0,
      driftDir: r.driftDir,
      driftTier: r.driftTier,
      boostTimer: Number(r.boostTimer.toFixed(2)),
      boostTier: r.boostTier,
      starTimer: Number(r.starTimer.toFixed(2)),
      spinTimer: Number(r.spinTimer.toFixed(2)),
      spinCause: r.spinCause || null,
      spinBy: r.spinBy || null,
      invulnTimer: Number(r.invulnTimer.toFixed(2)),
      sleighTimer: Number((r.sleighTimer || 0).toFixed(2)),
      shrinkTimer: Number((r.shrinkTimer || 0).toFixed(2)),
      trickActive: r.trickActive ? 1 : 0,
      trickType: r.trickType || 0,
      trickProgress: Number((r.trickProgress || 0).toFixed(2)),
      drafting: r.drafting ? 1 : 0,
      smartSteer: r.smartSteer ? 1 : 0,
      falling: r.falling ? 1 : 0,
      respawnTimer: Number((r.respawnTimer || 0).toFixed(2)),
      onWater: r.onWater ? 1 : 0,
      coins: r.coins || 0,
      lap: r.lap,
      checkpoint: r.checkpoint,
      totalProgress: Number(r.totalProgress.toFixed(4)),
      rank: r.rank,
      finished: r.finished ? 1 : 0,
      classified: r.classified ? 1 : 0,
      lastSector: r.lastSector || 0,
      finishTime: r.finishTime != null ? Number(r.finishTime.toFixed(3)) : null,
      item: r.item,
      itemCharges: r.itemCharges || 0,
      trailedItem: r.trailedItem || null,
      incomingWarning: r.incomingWarning || null,
      rouletteTimer: Number(r.rouletteTimer.toFixed(2)),
      rouletteDisplay: r.rouletteDisplay,
    }));

    broadcast({
      type: 'race_snapshot',
      raceId: activeRaceId,
      raceTime: raceState.raceTime,
      phase: raceState.phase,
      lanternLayersLit: raceState.lanternLayersLit || 0,
      graceRemaining: raceState.graceRemaining ?? null,
      racers: compactRacers,
      items: itemManager ? itemManager.getNetState() : null,
    });
  }

  /**
   * 20Hz guest state packet to host.
   */
  function maybeSendGuestState(nowMs, localRacer, itemUseRequested = false, stopRouletteRequested = false) {
    if (role !== 'guest' || !hostConn || !hostConn.open || !localRacer) return;
    if (!itemUseRequested && !stopRouletteRequested && nowMs - lastSendAt < 50) return; // 20Hz (immediate on item use / roulette stop)
    lastSendAt = nowMs;
    if (itemUseRequested || stopRouletteRequested) localActionSeq += 1;

    try {
      hostConn.send({
        type: 'client_state',
        raceId: activeRaceId,
        playerId: localPlayerId,
        actionSeq: localActionSeq,
        t: Number(localRacer.t.toFixed(5)),
        lat: Number(localRacer.lat.toFixed(2)),
        speed: Number(localRacer.speed.toFixed(2)),
        heading: Number(localRacer.heading.toFixed(3)),
        hopY: Number((localRacer.airY || localRacer.hopY || 0).toFixed(2)),
        airY: Number((localRacer.airY || 0).toFixed(2)),
        steer: Number(localRacer.steerInput.toFixed(2)),
        drifting: localRacer.drifting ? 1 : 0,
        driftDir: localRacer.driftDir,
        driftTier: localRacer.driftTier,
        boostTimer: Number(localRacer.boostTimer.toFixed(2)),
        boostTier: localRacer.boostTier,
        trickActive: localRacer.trickActive ? 1 : 0,
        trickType: localRacer.trickType || 0,
        trickProgress: Number((localRacer.trickProgress || 0).toFixed(2)),
        drafting: localRacer.drafting ? 1 : 0,
        smartSteer: localRacer.smartSteer ? 1 : 0,
        falling: localRacer.falling ? 1 : 0,
        respawnTimer: Number((localRacer.respawnTimer || 0).toFixed(2)),
        onWater: localRacer.onWater ? 1 : 0,
        lap: localRacer.lap,
        checkpoint: localRacer.checkpoint,
        totalProgress: Number(localRacer.totalProgress.toFixed(4)),
        finished: localRacer.finished ? 1 : 0,
        finishTime: localRacer.finishTime != null ? Number(localRacer.finishTime.toFixed(3)) : null,
        itemUse: itemUseRequested,
        stopRoulette: stopRouletteRequested,
      });
    } catch (_) {}
  }

  return {
    hostRoom,
    joinRoom,
    updateProfile,
    leaveRoom,
    setHostConfig,
    broadcastRaceStart,
    broadcastRaceResults,
    broadcastReturnLobby,
    broadcastShowPodium,
    maybeSendHostSnapshot,
    maybeSendGuestState,
    getGuestState: (playerId) => guestStates.get(playerId) || null,
    getRole: () => role,
    getRoomCode: () => roomCode,
    getPlayers: () => [...players],
    getLocalPlayerId: () => localPlayerId,
    isOnline: () => role === 'host' || role === 'guest',
    isHost: () => role === 'host',
    isGuest: () => role === 'guest',
  };
}
