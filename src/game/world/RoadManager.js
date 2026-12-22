import { GAME_CONFIG } from '../config.js';
import { AssetLibrary } from './AssetLibrary.js';
import { RoadSegment } from './RoadSegment.js';
import { sharedRoadPath } from './RoadPath.js';

export class RoadManager {
  constructor(scene, roadPath = sharedRoadPath) {
    this.scene = scene;
    this.roadPath = roadPath;
    this.assets = new AssetLibrary();
    this.segments = [];
    this.nextVariantIndex = 0;

    const len = GAME_CONFIG.segmentLength;
    const count = GAME_CONFIG.segmentCount;

    // Place 1 segment behind start (+len) and remaining extending forward (-Z)
    for (let i = 0; i < count; i++) {
      const segment = new RoadSegment(this.assets, i);
      const centerZ = len - i * len;
      segment.centerZ = centerZ;
      segment.configureFor(centerZ, this.nextVariantIndex++, this.roadPath);
      scene.add(segment.group);
      this.segments.push(segment);
    }

    this.frontMostZ = len - (count - 1) * len;
  }

  update(cameraZ) {
    const len = GAME_CONFIG.segmentLength;
    const recycleThreshold = cameraZ + GAME_CONFIG.recycleBehindCameraMargin;

    for (let i = 0; i < this.segments.length; i++) {
      const segment = this.segments[i];
      const frontEdgeZ = segment.centerZ - len * 0.5;

      if (frontEdgeZ > recycleThreshold) {
        this.frontMostZ -= len;
        segment.centerZ = this.frontMostZ;
        segment.configureFor(
          this.frontMostZ,
          this.nextVariantIndex++,
          this.roadPath
        );
      }
    }
  }

  reset() {
    const len = GAME_CONFIG.segmentLength;
    const count = this.segments.length;
    this.nextVariantIndex = 0;
    for (let i = 0; i < count; i++) {
      const centerZ = len - i * len;
      this.segments[i].centerZ = centerZ;
      this.segments[i].configureFor(
        centerZ,
        this.nextVariantIndex++,
        this.roadPath
      );
    }
    this.frontMostZ = len - (count - 1) * len;
  }

  dispose() {
    for (const segment of this.segments) {
      this.scene.remove(segment.group);
      segment.dispose();
    }
    this.segments = [];
    this.assets.dispose();
  }
}
