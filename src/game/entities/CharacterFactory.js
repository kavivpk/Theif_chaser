import * as THREE from 'three';

/**
 * Stylized human-proportioned cartoon runner rig builder.
 * Character faces -Z (forward) so the chase camera sees their back/3-quarter silhouette.
 * Preserves exact animation bone structure (bodyPivot, torsoGroup, headGroup,
 * leftArm/rightArm { shoulder, elbow, handAnchor }, leftLeg/rightLeg { hip, knee }).
 */
export function buildCartoonRunnerRig(palette) {
  const disposables = [];
  const track = (item) => {
    disposables.push(item);
    return item;
  };

  const mat = {
    skin: track(new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.62 })),
    torso: track(new THREE.MeshStandardMaterial({ color: palette.torso, roughness: 0.58 })),
    torsoAccent: track(
      new THREE.MeshStandardMaterial({ color: palette.torsoAccent, roughness: 0.45 })
    ),
    pants: track(new THREE.MeshStandardMaterial({ color: palette.pants, roughness: 0.72 })),
    shoes: track(new THREE.MeshStandardMaterial({ color: palette.shoes, roughness: 0.45 })),
    shoeSole: track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })),
    hat: track(new THREE.MeshStandardMaterial({ color: palette.hat, roughness: 0.58 })),
    hatAccent: track(
      new THREE.MeshStandardMaterial({ color: palette.hatAccent, roughness: 0.45 })
    ),
    hair: track(new THREE.MeshStandardMaterial({ color: palette.hair ?? 0x2d1b12, roughness: 0.75 })),
    eyeWhite: track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })),
    dark: track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 })),
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft ground contact shadow disc
  const contactGeo = track(new THREE.CircleGeometry(0.54, 18));
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // --- Torso (tapered athletic chest + pelvis + belt + neck) ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.24, 0);
  bodyPivot.add(torsoGroup);

  const chestGeo = track(new THREE.CylinderGeometry(0.28, 0.23, 0.54, 14));
  const chest = new THREE.Mesh(chestGeo, mat.torso);
  chest.scale.set(1.08, 1.0, 0.68);
  chest.position.y = 0.04;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoGroup.add(chest);

  const pelvisGeo = track(new THREE.CylinderGeometry(0.22, 0.23, 0.2, 12));
  const pelvis = new THREE.Mesh(pelvisGeo, mat.pants);
  pelvis.scale.set(1.04, 1.0, 0.68);
  pelvis.position.y = -0.3;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  const beltGeo = track(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 14));
  const belt = new THREE.Mesh(beltGeo, mat.torsoAccent);
  belt.scale.set(1.06, 1.0, 0.72);
  belt.position.y = -0.22;
  belt.castShadow = true;
  torsoGroup.add(belt);

  const buckleGeo = track(new THREE.BoxGeometry(0.11, 0.09, 0.05));
  const buckle = new THREE.Mesh(buckleGeo, mat.hatAccent);
  buckle.position.set(0, -0.22, -0.17);
  torsoGroup.add(buckle);

  const neckGeo = track(new THREE.CylinderGeometry(0.088, 0.105, 0.16, 10));
  const neck = new THREE.Mesh(neckGeo, mat.skin);
  neck.position.y = 0.36;
  neck.castShadow = true;
  torsoGroup.add(neck);

  // --- Sculpted Head & Expressive Face ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.48, 0);
  torsoGroup.add(headGroup);

  const craniumGeo = track(new THREE.SphereGeometry(0.24, 16, 14));
  const cranium = new THREE.Mesh(craniumGeo, mat.skin);
  cranium.scale.set(0.94, 1.08, 0.96);
  cranium.position.y = 0.18;
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  // Ears
  const earGeo = track(new THREE.SphereGeometry(0.055, 8, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, mat.skin);
    ear.scale.set(0.6, 1.1, 0.8);
    ear.position.set(side * 0.225, 0.17, 0.0);
    headGroup.add(ear);
  }

  // Nose bridge facing -Z
  const noseGeo = track(new THREE.SphereGeometry(0.036, 8, 8));
  const nose = new THREE.Mesh(noseGeo, mat.skin);
  nose.scale.set(0.9, 1.1, 1.3);
  nose.position.set(0, 0.16, -0.23);
  headGroup.add(nose);

  // Eyes (white sclera + dark iris + brow) facing -Z
  const scleraGeo = track(new THREE.SphereGeometry(0.042, 8, 8));
  const irisGeo = track(new THREE.SphereGeometry(0.025, 8, 8));
  const browGeo = track(new THREE.BoxGeometry(0.085, 0.022, 0.03));

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(scleraGeo, mat.eyeWhite);
    sclera.scale.set(1, 1.15, 0.5);
    sclera.position.set(side * 0.082, 0.21, -0.205);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, mat.dark);
    iris.scale.set(1, 1.1, 0.6);
    iris.position.set(side * 0.082, 0.21, -0.222);
    headGroup.add(iris);

    const brow = new THREE.Mesh(browGeo, mat.hair);
    brow.position.set(side * 0.082, 0.265, -0.205);
    brow.rotation.z = side * -0.08;
    headGroup.add(brow);
  }

  // Natural back hair rim
  const hairBackGeo = track(new THREE.SphereGeometry(0.235, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65));
  const hairBack = new THREE.Mesh(hairBackGeo, mat.hair);
  hairBack.position.set(0, 0.21, 0.025);
  hairBack.rotation.x = 0.22;
  headGroup.add(hairBack);

  // --- Articulated Tapered Arms & Sculpted Hands ---
  const shoulderCapGeo = track(new THREE.SphereGeometry(0.095, 10, 8));
  const upperArmGeo = track(new THREE.CylinderGeometry(0.082, 0.068, 0.31, 10));
  const elbowJointGeo = track(new THREE.SphereGeometry(0.066, 8, 8));
  const forearmGeo = track(new THREE.CylinderGeometry(0.066, 0.055, 0.29, 10));
  const handPalmGeo = track(new THREE.SphereGeometry(0.066, 10, 8));
  const thumbGeo = track(new THREE.CapsuleGeometry(0.02, 0.04, 4, 6));

  function createArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.25, 0);
    torsoGroup.add(shoulder);

    const cap = new THREE.Mesh(shoulderCapGeo, mat.torso);
    cap.castShadow = true;
    shoulder.add(cap);

    const upper = new THREE.Mesh(upperArmGeo, mat.torso);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    shoulder.add(elbow);

    const joint = new THREE.Mesh(elbowJointGeo, mat.skin);
    elbow.add(joint);

    const forearm = new THREE.Mesh(forearmGeo, mat.skin);
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(handPalmGeo, mat.skin);
    hand.scale.set(0.85, 1.15, 1.0);
    hand.position.y = -0.31;
    hand.castShadow = true;
    elbow.add(hand);

    const thumb = new THREE.Mesh(thumbGeo, mat.skin);
    thumb.position.set(-side * 0.045, -0.29, -0.04);
    thumb.rotation.z = side * 0.45;
    elbow.add(thumb);

    const handAnchor = new THREE.Group();
    handAnchor.position.set(side * 0.04, -0.34, -0.06);
    elbow.add(handAnchor);

    return { shoulder, elbow, handAnchor };
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);

  // --- Articulated Tapered Legs & Sculpted Sneakers ---
  const thighGeo = track(new THREE.CylinderGeometry(0.115, 0.092, 0.4, 10));
  const kneeJointGeo = track(new THREE.SphereGeometry(0.088, 8, 8));
  const shinGeo = track(new THREE.CylinderGeometry(0.09, 0.072, 0.38, 10));
  const shoeUpperGeo = track(new THREE.CapsuleGeometry(0.085, 0.14, 6, 8));
  const soleGeo = track(new THREE.BoxGeometry(0.18, 0.055, 0.34));

  function createLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, 0.86, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(thighGeo, mat.pants);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const joint = new THREE.Mesh(kneeJointGeo, mat.pants);
    knee.add(joint);

    const shin = new THREE.Mesh(shinGeo, mat.pants);
    shin.position.y = -0.19;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(shoeUpperGeo, mat.shoes);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.39, -0.055);
    shoe.castShadow = true;
    knee.add(shoe);

    const sole = new THREE.Mesh(soleGeo, mat.shoeSole);
    sole.position.set(0, -0.44, -0.06);
    knee.add(sole);

    return { hip, knee };
  }

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);

  return {
    root,
    bodyPivot,
    contactShadow,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    mat,
    track,
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
