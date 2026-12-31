import * as THREE from 'three';

/**
 * Builds an articulated Tesla Optimus-inspired humanoid robot with:
 * - Sculpted pearl-white outer armor plates + glossy obsidian-black chassis joints
 * - Iconic smooth curved matte-black face visor with dynamic reactive LED strip
 * - Telescoping titanium anchor pins inside BOTH boot soles
 * - Expanding ribbed orange/amber rubber elastomer inserts that visibly deploy into the floor holes!
 */
export function createTeslaRobot() {
  const root = new THREE.Group(); // World XZ position & yaw heading

  // Lean pivot right at boot sole contact point (so toppling pivots realistically over the feet!)
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  // Materials matching the Tesla Optimus aesthetic
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xf0f3f7,
    metalness: 0.25,
    roughness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd3dbe6,
    metalness: 0.45,
    roughness: 0.3,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    metalness: 0.65,
    roughness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x05070c,
    metalness: 0.92,
    roughness: 0.08,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x38e8ff,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const pinSteelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d4e3,
    metalness: 0.92,
    roughness: 0.18,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0xff7a1a,
    emissive: 0xff5a00,
    emissiveIntensity: 0.18,
    roughness: 0.85,
    metalness: 0.05,
  });

  // Hip height when standing upright
  const body = new THREE.Group();
  body.position.set(0, 0.98, 0);
  leanPivot.add(body);

  // ---- PELVIS / WAIST ----
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.21), armorMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  body.add(pelvis);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.24, 16), jointMat);
  spine.position.set(0, 0.16, 0);
  spine.castShadow = true;
  body.add(spine);

  // ---- TORSO (sleek tapered Optimus chest) ----
  const torso = new THREE.Group();
  torso.position.set(0, 0.24, 0);
  body.add(torso);

  const coreBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.2), jointMat);
  coreBack.position.set(0, 0.22, -0.02);
  coreBack.castShadow = true;
  torso.add(coreBack);

  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.44, 12), armorMat);
  chestPlate.scale.set(1.06, 1, 0.64);
  chestPlate.position.set(0, 0.23, 0.025);
  chestPlate.castShadow = true;
  chestPlate.receiveShadow = true;
  torso.add(chestPlate);

  // Subtle Tesla-like V sternum accent line + power core LED
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.04), jointMat);
  sternum.position.set(0, 0.26, 0.155);
  torso.add(sternum);

  const chestLed = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.02), ledMat);
  chestLed.position.set(0, 0.34, 0.165);
  torso.add(chestLed);

  // Backpack battery module
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.31, 0.12), armorMat);
  backpack.position.set(0, 0.25, -0.14);
  backpack.castShadow = true;
  torso.add(backpack);

  const packVent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.02), ledMat);
  packVent.position.set(0, 0.33, -0.205);
  torso.add(packVent);

  // Collar / neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.13, 14), jointMat);
  neck.position.set(0, 0.48, 0);
  torso.add(neck);

  // ---- HEAD (iconic sleek white shell + curved glossy black visor) ----
  const head = new THREE.Group();
  head.position.set(0, 0.63, 0.01);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 20), armorMat);
  skull.scale.set(0.86, 1.08, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Glossy black Optimus visor covering the front face
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 24, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.64),
    visorMat
  );
  visor.rotation.y = Math.PI * 0.5;
  visor.scale.set(0.89, 1.06, 1.0);
  visor.position.set(0, -0.005, 0.016);
  head.add(visor);

  // Subtle glowing status eye bar embedded in visor
  const visorBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.018), ledMat);
  visorBar.position.set(0, 0.015, 0.138);
  head.add(visorBar);

  // ---- ARMS (articulated shoulders, elbows, forearms, gripping hands) ----
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.37, 0.01);
    torso.add(shoulder);

    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), jointMat);
    shoulder.add(shoulderJoint);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), armorMat);
    pauldron.scale.set(1.0, 0.85, 1.0);
    pauldron.position.set(side * 0.018, 0.025, 0);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    // Upper arm
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.29, 14), armorMat);
    upperArm.position.set(side * 0.015, -0.15, 0);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.015, -0.31, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), jointMat);
    elbow.add(elbowJoint);

    // Forearm (tapered Optimus aesthetic)
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.29, 14), armorMat);
    forearm.position.set(0, -0.15, 0);
    forearm.castShadow = true;
    elbow.add(forearm);

    const wristLed = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.006, 8, 18), ledMat);
    wristLed.rotation.x = Math.PI / 2;
    wristLed.position.set(0, -0.25, 0);
    elbow.add(wristLed);

    // Articulated dark mechanical hand
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.055), jointMat);
    hand.position.set(0, -0.33, 0.01);
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow, hand };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // ---- LEGS & ANCHOR-PIN BOOTS ----
  const anchorAssemblies = [];

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.118, -0.06, 0);
    body.add(hip);

    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), jointMat);
    hip.add(hipJoint);

    // Thigh armor shell
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.42, 14), armorMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), jointMat);
    knee.add(kneeJoint);

    const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.085, 0.04), trimMat);
    kneeCap.position.set(0, 0, 0.048);
    knee.add(kneeCap);

    // Lower shin
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.4, 14), armorMat);
    shin.position.set(0, -0.21, 0);
    shin.castShadow = true;
    knee.add(shin);

    // Boot / Shoe with Anchor-Pin Mechanism!
    const foot = new THREE.Group();
    foot.position.set(0, -0.43, 0.045);
    knee.add(foot);

    const ankleJoint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), jointMat);
    ankleJoint.position.set(0, 0.02, -0.04);
    foot.add(ankleJoint);

    // Boot upper shell
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.078, 0.27), armorMat);
    shoeUpper.position.set(0, 0.0, 0.015);
    shoeUpper.castShadow = true;
    shoeUpper.receiveShadow = true;
    foot.add(shoeUpper);

    // Heavy rubber sole with visible anchor housing bezel
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.29), jointMat);
    sole.position.set(0, -0.042, 0.015);
    sole.castShadow = true;
    foot.add(sole);

    // Side status indicator strip on the boot housing (glows green when anchored!)
    const bootStrip = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.014, 0.14), ledMat);
    bootStrip.position.set(0, -0.016, 0.0);
    foot.add(bootStrip);

    // ---- FLOOR ANCHOR PIN + EXPANDING RUBBER INSERT ----
    // Attached inside `root` directly under the boot so it stays visually locked straight into the floor hole!
    const pinUnit = new THREE.Group();
    pinUnit.position.set(side * 0.118, 0.02, 0.045);
    root.add(pinUnit);

    // Housing flange sitting on floor rim around the hole
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.022, 18), trimMat);
    flange.position.set(0, 0.01, 0);
    pinUnit.add(flange);

    // Telescoping titanium pin shaft that ejects downward from the boot sole
    const pinShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.28, 16), pinSteelMat);
    pinShaft.position.set(0, 0.14, 0);
    pinShaft.visible = false;
    pinUnit.add(pinShaft);

    // Side-visible hydraulic lock collar ring above the flange so pins read clearly in Close-Up!
    const pinPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.09, 16), pinSteelMat);
    pinPiston.position.set(0, 0.09, 0);
    pinPiston.visible = false;
    pinUnit.add(pinPiston);

    // Expanding ribbed orange rubber insert collar that swells outward into the floor hole!
    const rubberGroup = new THREE.Group();
    rubberGroup.position.set(0, 0.026, 0);
    rubberGroup.visible = false;
    pinUnit.add(rubberGroup);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 10, 20), rubberMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -0.02 + i * 0.014;
      rubberGroup.add(rib);
    }

    // Glowing anchor lock ring sitting flush on the perforated steel floor
    const lockRingMat = new THREE.MeshBasicMaterial({
      color: 0x2ee58d,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.128, 28), lockRingMat);
    lockRing.rotation.x = -Math.PI / 2;
    lockRing.position.set(0, 0.006, 0);
    pinUnit.add(lockRing);

    // Subtle target reticle when UNLOCKED (shows the grid hole aligned below each boot!)
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.058, 0.072, 24), targetRingMat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.set(0, 0.005, 0);
    pinUnit.add(targetRing);

    anchorAssemblies.push({
      side,
      pinUnit,
      pinShaft,
      pinPiston,
      rubberGroup,
      flange,
      lockRing,
      lockRingMat,
      targetRing,
      targetRingMat,
    });

    return { hip, knee, foot };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Subtle floor footprint / Center-of-Mass plumb-line indicator under the robot
  const comDotMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.9,
  });
  const comDot = new THREE.Mesh(new THREE.CircleGeometry(0.065, 20), comDotMat);
  comDot.rotation.x = -Math.PI / 2;
  comDot.position.set(0, 0.012, 0);
  root.add(comDot);

  // Base support boundary ring
  const supportRingMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const supportRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.31, 32), supportRingMat);
  supportRing.rotation.x = -Math.PI / 2;
  supportRing.position.set(0, 0.009, 0);
  root.add(supportRing);

  // Hold anchor point right in front of the robot's hands
  const holdAnchor = new THREE.Group();
  holdAnchor.position.set(0, 1.32, 0.72);
  torso.add(holdAnchor);

  /**
   * Updates animated joints, LED colors, anchor pin extension, expanding rubber insert,
   * and walking / carrying / bracing / topple pose.
   */
  function updatePose({
    time,
    moveSpeed,
    walkPhase,
    holding,
    holdHeightOffset,
    anchorProgress, // 0 = unlocked, 1 = fully locked with expanded rubber insert
    tiltX,
    tiltZ,
    loadRatio, // 0..1+
    toppled,
  }) {
    // Lean / topple pivot
    leanPivot.rotation.x = tiltX;
    leanPivot.rotation.z = tiltZ;

    // Slight crouch when anchored & bracing against a heavy load
    const crouch = anchorProgress * 0.085 + Math.min(0.06, holding ? 0.035 : 0);
    const bob = moveSpeed > 0.05 && anchorProgress < 0.2 ? Math.abs(Math.sin(walkPhase * 2)) * 0.042 : Math.sin(time * 2.2) * 0.009;
    body.position.y = 0.98 - crouch + bob;

    // Walking gait
    const stride = anchorProgress < 0.1 ? Math.min(1, moveSpeed / 2.6) : 0;
    const legSwing = Math.sin(walkPhase) * 0.5 * stride;
    leftLeg.hip.rotation.x = legSwing - crouch * 1.4;
    rightLeg.hip.rotation.x = -legSwing - crouch * 1.4;
    leftLeg.knee.rotation.x = Math.max(0, -legSwing * 0.8) + crouch * 2.8;
    rightLeg.knee.rotation.x = Math.max(0, legSwing * 0.8) + crouch * 2.8;
    leftLeg.foot.rotation.x = -leftLeg.hip.rotation.x - leftLeg.knee.rotation.x;
    rightLeg.foot.rotation.x = -rightLeg.hip.rotation.x - rightLeg.knee.rotation.x;

    // Arms: swinging naturally when empty, raised forward & gripping when carrying a block!
    if (holding) {
      const liftAngle = -1.35 - Math.min(0.95, Math.max(-0.35, holdHeightOffset * 0.36));
      leftArm.shoulder.rotation.x = liftAngle;
      rightArm.shoulder.rotation.x = liftAngle;
      leftArm.shoulder.rotation.z = -0.14;
      rightArm.shoulder.rotation.z = 0.14;
      leftArm.elbow.rotation.x = -0.45 + holdHeightOffset * 0.08;
      rightArm.elbow.rotation.x = -0.45 + holdHeightOffset * 0.08;
      holdAnchor.position.set(0, -0.05 + holdHeightOffset * 0.55, 0.98);
    } else {
      const armSwing = Math.sin(walkPhase) * 0.38 * stride;
      leftArm.shoulder.rotation.x = -armSwing;
      rightArm.shoulder.rotation.x = armSwing;
      leftArm.shoulder.rotation.z = 0.08;
      rightArm.shoulder.rotation.z = -0.08;
      leftArm.elbow.rotation.x = -0.18 - Math.abs(armSwing) * 0.2;
      rightArm.elbow.rotation.x = -0.18 - Math.abs(armSwing) * 0.2;
    }

    // Subtle head look stabilization
    head.rotation.x = -tiltX * 0.25 + (holding ? -0.12 : 0);
    head.rotation.y = Math.sin(time * 0.7) * 0.06 * (1 - stride * 0.6);

    // Animate anchor pin ejection + expanding rubber insert into floor holes!
    const p = anchorProgress;
    for (const a of anchorAssemblies) {
      // Pin slides down from inside boot sole into the hole
      const showPin = p > 0.02;
      a.pinShaft.visible = showPin;
      a.pinPiston.visible = showPin;
      a.rubberGroup.visible = p > 0.18;

      a.pinShaft.position.y = 0.16 - Math.min(1, p / 0.55) * 0.14;
      a.pinPiston.position.y = 0.085 - Math.min(1, p / 0.55) * 0.045;
      a.flange.position.y = 0.015 + (1 - p) * 0.03;

      // Rubber elastomer insert swells radially once the pin enters the hole!
      const expand = Math.max(0, (p - 0.25) / 0.75);
      const easeOut = 1 - Math.pow(1 - expand, 3);
      const scaleXZ = 0.55 + easeOut * 0.48;
      const scaleY = 1.1 - easeOut * 0.2;
      a.rubberGroup.scale.set(scaleXZ, scaleY, scaleXZ);
      a.rubberGroup.position.y = 0.016 - easeOut * 0.008;

      // Glow intensity reflects lock state
      rubberMat.emissiveIntensity = 0.15 + easeOut * 0.65;

      // Floor lock ring & target reticle
      a.lockRingMat.opacity = p * (0.65 + 0.25 * Math.sin(time * 5));
      const ringScale = 1 + p * 0.28 + Math.sin(time * 4) * 0.04 * p;
      a.lockRing.scale.set(ringScale, ringScale, 1);

      a.targetRingMat.opacity = (1 - p) * 0.55;
    }

    // Reactive LED visor & status strips
    if (toppled || loadRatio > 0.9) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 18);
      ledMat.color.setHex(0xff3b52);
      ledMat.emissive.setHex(0xff2040);
      ledMat.emissiveIntensity = 1.4 + pulse * 1.8;
    } else if (loadRatio > 0.68) {
      ledMat.color.setHex(0xffae34);
      ledMat.emissive.setHex(0xff9900);
      ledMat.emissiveIntensity = 1.8;
    } else if (p > 0.7) {
      ledMat.color.setHex(0x2ee58d);
      ledMat.emissive.setHex(0x1cd47d);
      ledMat.emissiveIntensity = 1.9;
    } else {
      ledMat.color.setHex(0x38e8ff);
      ledMat.emissive.setHex(0x20d6f2);
      ledMat.emissiveIntensity = 1.6;
    }

    // Support boundary ring expands dramatically when anchored!
    const supScale = 1 + p * 0.85;
    supportRing.scale.set(supScale, supScale, 1);
    supportRingMat.color.setHex(loadRatio > 0.85 ? 0xff4c61 : loadRatio > 0.62 ? 0xffae34 : p > 0.5 ? 0x2ee58d : 0x38e8ff);
    supportRingMat.opacity = 0.3 + p * 0.25;

    // Move Center-of-Mass plumb-line dot inside support ring based on tilt
    const maxVis = 0.27 * supScale;
    comDot.position.set(
      THREE.MathUtils.clamp(-tiltZ * 1.35, -maxVis, maxVis),
      0.014,
      THREE.MathUtils.clamp(tiltX * 1.35, -maxVis, maxVis)
    );
    comDotMat.color.setHex(loadRatio > 0.85 ? 0xff4c61 : loadRatio > 0.62 ? 0xffae34 : p > 0.5 ? 0x2ee58d : 0x38e8ff);
  }

  return {
    root,
    leanPivot,
    torso,
    holdAnchor,
    anchorAssemblies,
    updatePose,
  };
}
