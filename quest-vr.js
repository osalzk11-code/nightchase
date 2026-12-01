import * as THREE from 'three';

(() => {
  let renderer, scene, camera, rig, hud, hudCanvas, hudCtx, lights = [], helpers = [], monster, exit, room;
  let running = false, collected = 0, elapsed = 0, lastTime = 0, roundOver = false;
  const ui = message => {
    if (!hudCtx) return;
    hudCtx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
    hudCtx.fillStyle = 'rgba(8,18,17,.78)';
    hudCtx.beginPath();
    hudCtx.roundRect(10, 10, 492, 108, 22);
    hudCtx.fill();
    hudCtx.strokeStyle = 'rgba(222,246,182,.72)';
    hudCtx.lineWidth = 3;
    hudCtx.stroke();
    hudCtx.fillStyle = '#e5f39a';
    hudCtx.font = 'bold 28px system-ui';
    hudCtx.fillText(message || `SIGNAL LIGHTS  ${collected} / 10`, 30, 54);
    hudCtx.fillStyle = '#f4f5dc';
    hudCtx.font = '18px system-ui';
    hudCtx.fillText(roundOver ? 'Press the headset menu to leave VR' : 'Left stick: move  ·  Right stick: turn', 30, 87);
    if (hud?.material?.map) hud.material.map.needsUpdate = true;
  };
  const rand = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  function mat(color, roughness = .8, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  }
  function makePerson(color, height = 1.55) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.28, height * .48, 4, 8), mat(color));
    body.position.y = height * .48;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.23, 14, 12), mat('#f5dfb5'));
    head.position.y = height * .91;
    group.add(head);
    const badge = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), mat('#e5ff7b', .35, { emissive: '#b8d84f', emissiveIntensity: 1.4 }));
    badge.position.set(0, height * .55, -.27);
    group.add(badge);
    return group;
  }
  function buildWorld() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#9bc9dc');
    scene.fog = new THREE.Fog('#a3c9ce', 24, 58);
    camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .05, 90);
    camera.position.set(0, 0, 0);
    rig = new THREE.Group(); rig.add(camera); scene.add(rig); rig.position.set(0, 0, 0);
    scene.add(new THREE.HemisphereLight('#e5f8ff', '#6b8554', 2.1));
    const sun = new THREE.DirectionalLight('#fff5ce', 3.0); sun.position.set(-9, 18, -5); scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('#78a866'));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.08; scene.add(floor);
    const randAt = rand(4051);
    const trunkMat = mat('#765139'), leafMat = mat('#397d50'), leafLight = mat('#62a45d');
    for (let i = 0; i < 55; i++) {
      const x = -14 + randAt() * 28, z = -14 + randAt() * 28;
      if (Math.hypot(x, z) < 3.6 || Math.hypot(x - 12, z + 12) < 2.8) continue;
      const h = 2.6 + randAt() * 2.0, tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.14, .22, h * .43, 7), trunkMat); trunk.position.y = h * .215; tree.add(trunk);
      for (let k = 0; k < 3; k++) {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(h * (.23 - k * .025), h * .38, 8), k === 1 ? leafLight : leafMat);
        crown.position.y = h * (.43 + k * .19); tree.add(crown);
      }
      tree.position.set(x, 0, z); scene.add(tree);
    }
    // Eight warm lanterns mark the broad, wall-free playfield.
    const lampSpots = [[-8,-8],[8,-8],[-8,8],[8,8],[0,-12],[-12,0],[12,0],[0,12]];
    for (const [x,z] of lampSpots) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,2.15,8), trunkMat); pole.position.set(x,1.05,z); scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.19,12,10), mat('#ffe9a0',.28,{emissive:'#ffd95b',emissiveIntensity:2})); bulb.position.set(x,2.18,z); scene.add(bulb);
      const glow = new THREE.PointLight('#ffdf87', 15, 8, 2); glow.position.set(x,2.18,z); scene.add(glow);
    }
    // Glowing signal lights, spread across the larger clearing.
    const spots = [[-9,-7],[-3,-12],[5,-11],[11,-6],[-12,0],[8,1],[-9,9],[0,11],[11,8],[3,5]];
    lights = spots.map(([x,z]) => {
      const group = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.4,.5,.13,16), mat('#d7c687')); base.position.y=.07; group.add(base);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.24,16,14), mat('#f4ff98',.22,{emissive:'#e4ff55',emissiveIntensity:2.5})); orb.position.y=.58; group.add(orb);
      const glow = new THREE.PointLight('#eaff8c', 7, 5, 2); glow.position.y=.7; group.add(glow);
      group.position.set(x,0,z); scene.add(group); return {group,orb,x,z,got:false};
    });
    helpers = [[-1,1],[1,1],[0,2]].map(([x,z],i) => {
      const model = makePerson(['#5e9d52','#467e9b','#ba8a49'][i]); model.position.set(x,0,z); scene.add(model); return {model,x,z};
    });
    monster = makePerson('#503c3a',1.9); monster.position.set(-12,0,12); scene.add(monster);
    // A bright open arch marks the exit.
    exit = new THREE.Group();
    const gold = mat('#ffe79a',.28,{emissive:'#ffd65e',emissiveIntensity:1.4});
    const postGeo = new THREE.CylinderGeometry(.12,.16,2.8,10);
    for (const x of [-1.15,1.15]) { const post = new THREE.Mesh(postGeo,gold); post.position.set(x,1.4,0); exit.add(post); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.5,.18,.2),gold); beam.position.y=2.78; exit.add(beam);
    const exitLight = new THREE.PointLight('#fff0aa',22,10,2); exitLight.position.set(0,2.2,0); exit.add(exitLight);
    exit.position.set(12,0,-12); scene.add(exit);
    // Head-locked information panel remains readable in both Quest eyes.
    hudCanvas=document.createElement('canvas');hudCanvas.width=512;hudCanvas.height=128;hudCtx=hudCanvas.getContext('2d');
    const tex=new THREE.CanvasTexture(hudCanvas);tex.colorSpace=THREE.SRGBColorSpace;
    hud=new THREE.Mesh(new THREE.PlaneGeometry(1.45,.36),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthTest:false}));
    hud.position.set(0,.28,-1.5);camera.add(hud);ui();
  }
  function stick(source) {
    const axes=source?.gamepad?.axes||[]; if(axes.length>=4&&(Math.abs(axes[2])+Math.abs(axes[3])>Math.abs(axes[0])+Math.abs(axes[1]))) return [axes[2]||0,axes[3]||0];
    return [axes[0]||0,axes[1]||0];
  }
  function update(dt) {
    if(roundOver) return;
    const session=renderer.xr.getSession(), sources=[...(session?.inputSources||[])];
    const left=stick(sources.find(s=>s.handedness==='left')), right=stick(sources.find(s=>s.handedness==='right'));
    rig.rotation.y-=right[0]*dt*1.7;
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));forward.y=0;forward.normalize();
    const side=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize();
    rig.position.addScaledVector(forward,-left[1]*dt*3.1);rig.position.addScaledVector(side,left[0]*dt*3.1);
    rig.position.x=THREE.MathUtils.clamp(rig.position.x,-14,14);rig.position.z=THREE.MathUtils.clamp(rig.position.z,-14,14);
    const p=rig.position;
    for(const bot of helpers){let target=lights.filter(l=>!l.got).sort((a,b)=>Math.hypot(a.x-bot.x,a.z-bot.z)-Math.hypot(b.x-bot.x,b.z-bot.z))[0];if(target){let dx=target.x-bot.x,dz=target.z-bot.z,d=Math.hypot(dx,dz);if(d>.65){bot.x+=dx/d*dt*1.05;bot.z+=dz/d*dt*1.05;bot.model.position.set(bot.x,0,bot.z);bot.model.rotation.y=Math.atan2(dx,dz)}if(d<.85){target.got=true;target.group.visible=false;collected++;ui()}}}
    for(const l of lights)if(!l.got&&Math.hypot(l.x-p.x,l.z-p.z)<1){l.got=true;l.group.visible=false;collected++;ui()}
    const dx=p.x-monster.position.x,dz=p.z-monster.position.z,d=Math.hypot(dx,dz);if(d<18&&d>.8){monster.position.x+=dx/d*dt*1.2;monster.position.z+=dz/d*dt*1.2;monster.rotation.y=Math.atan2(dx,dz)}
    if(d<1){roundOver=true;ui('THE MONSTER CAUGHT YOU')}
    if(collected>=10&&Math.hypot(p.x-12,p.z+12)<2){roundOver=true;ui('YOU ESCAPED — GREAT TEAMWORK!')}
    elapsed+=dt;for(const l of lights)if(!l.got)l.orb.position.y=.58+Math.sin(elapsed*2.2+l.x)*.08;
  }
  function onResize(){if(!renderer||renderer.xr.isPresenting)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
  async function enterQuestVR(){
    if(!navigator.xr){document.querySelector('#questNote').textContent='For Meta Quest 3S, open the hosted HTTPS game in Quest Browser, then tap Enter Quest VR.';document.querySelector('#mapStatus').textContent='Open this game in Meta Quest Browser over HTTPS';return}
    if(!renderer){
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight);renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.domElement.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:9999;display:none';document.body.appendChild(renderer.domElement);buildWorld();window.addEventListener('resize',onResize);
    }
    try{
      // Called directly from the user's button press so Quest can grant immersive mode.
      const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});
      await renderer.xr.setSession(session);renderer.domElement.style.display='block';window.questVRActive=true;running=true;roundOver=false;collected=0;elapsed=0;lastTime=performance.now();rig.position.set(0,0,0);monster.position.set(-12,0,12);helpers.forEach((b,i)=>{const p=[[-1,1],[1,1],[0,2]][i];b.x=p[0];b.z=p[1];b.model.position.set(b.x,0,b.z)});lights.forEach(l=>{l.got=false;l.group.visible=true});ui();
      session.addEventListener('end',()=>{running=false;window.questVRActive=false;renderer.setAnimationLoop(null);renderer.domElement.style.display='none';document.querySelector('#mapStatus').textContent='QUEST VR SESSION ENDED'});
      renderer.setAnimationLoop((time)=>{const dt=Math.min(.05,((time-lastTime)||0)/1000);lastTime=time;if(running)update(dt);renderer.render(scene,camera)});
    }catch(error){const note=error?.name==='SecurityError'?'Quest VR needs the hosted HTTPS game link.':'Open the hosted game in Quest Browser and try Enter Quest VR again.';document.querySelector('#questNote').textContent=note;document.querySelector('#mapStatus').textContent=note}
  }
  window.enterQuestVR=enterQuestVR;
})();
