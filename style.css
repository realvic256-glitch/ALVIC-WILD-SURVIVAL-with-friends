* { box-sizing: border-box; }
body { margin: 0; background: #101820; color: white; font-family: Arial, sans-serif; text-align: center; }
.game-container { width: 95%; max-width: 950px; margin: 35px auto; }
h1 { color: #f5c542; font-size: 38px; letter-spacing: 4px; }
.subtitle { color: #b8c4ce; }
canvas { display: block; width: 100%; max-width: 900px; height: auto; margin: 0 auto; border: 4px solid #f5c542; border-radius: 10px; touch-action: none; }
.controls { margin-top: 15px; color: #f5c542; font-weight: bold; }
#mobileControls { display: flex; justify-content: space-between; align-items: center; gap: 15px; margin: 12px auto; padding: 10px; }
.attacks { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
button { background: #222; color: white; border: 2px solid #777; border-radius: 12px; min-width: 58px; min-height: 48px; font-size: 13px; font-weight: bold; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
button:active { background: #e63946; }
button[hidden] { display: none; }
.jump { background: #2a7f46; }
#stick { flex: 0 0 auto; width: 130px; height: 130px; border-radius: 50%; background: rgba(0,0,0,0.3); border: 3px solid rgba(255,255,255,0.45); display: flex; align-items: center; justify-content: center; touch-action: none; user-select: none; -webkit-user-select: none; }
#knob { width: 58px; height: 58px; border-radius: 50%; background: #f5c542; pointer-events: none; }
body.menu #mobileControls { visibility: hidden; }
#rotate { display: none; }

@media (orientation: portrait) and (pointer: coarse) {
    #rotate { display: flex; flex-direction: column; justify-content: center; position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 20; background: #101820; color: #f5c542; font-size: 24px; line-height: 2; }
}

/* sideways phone: joystick on the far left, buttons on the far right, game between */
@media (orientation: landscape) and (max-height: 600px) {
    body { overflow: hidden; }
    .game-container { width: 100%; max-width: none; margin: 0; }
    h1, .subtitle, .controls { display: none; }
    canvas { width: calc(100vw - 290px); max-width: none; height: 100vh; height: 100dvh; margin: 0 140px 0 150px; object-fit: contain; border: 0; border-radius: 0; }
    body.menu canvas { width: 100vw; margin: 0; }
    #mobileControls { margin: 0; padding: 0; }
    #stick { position: fixed; left: 6px; bottom: 16px; }
    .attacks { position: fixed; right: 4px; top: 8px; width: 129px; gap: 5px; justify-content: flex-start; }
    .attacks button { width: 62px; min-width: 0; min-height: 0; height: calc((100vh - 40px) / 5); max-height: 58px; padding: 0; }
}
