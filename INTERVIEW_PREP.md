# BIM Viewer Interview Preparation

## Question 1: Viewer is slow with large models - how would you debug this?

### Initial Assessment & Profiling

**Step 1: Gather Metrics**
```javascript
// Use existing stats.js integration in Viewer3D.ts
- Check FPS (target: 60fps, acceptable: >30fps)
- Monitor memory usage (watch for memory leaks)
- Check WebGL draw calls via renderer.info
- Track object counts (meshes, geometries, materials)
```

**Step 2: Identify the Bottleneck**

The bottleneck could be in:
1. **CPU-bound** - JavaScript execution, scene graph traversal
2. **GPU-bound** - Too many draw calls, complex shaders, overdraw
3. **Memory-bound** - Geometry/texture sizes, GC pauses
4. **I/O-bound** - Model loading, network latency

**Debugging Tools to Use:**

```javascript
// 1. Chrome DevTools Performance Profiler
// Record a session while interacting with the model
// Look for:
// - Long frames (>16ms for 60fps)
// - Function call bottlenecks
// - Garbage collection spikes

// 2. WebGL Inspector / Spector.js
// Analyze draw calls and state changes
// Check texture sizes and shader complexity

// 3. Three.js Renderer Info
console.log(viewer.renderer.info);
// Output: {
//   memory: { geometries, textures },
//   render: { calls, triangles, points, lines, frame }
// }

// 4. Model Statistics (already in BottomBar component)
// - Total objects/components
// - Total points/vertices
// - Total faces/triangles
// - Total materials
```

### Common Performance Issues & Solutions

#### Issue 1: Too Many Draw Calls

**Diagnosis:**
```javascript
if (renderer.info.render.calls > 1000) {
  console.warn('Too many draw calls!');
}
```

**Solutions (already implemented in this codebase):**

1. **Geometry Instancing** (`src/core/helpers/InstantiateHelper.ts`)
   ```typescript
   // Use InstancedMesh for repeated objects (columns, windows, etc.)
   // Can reduce 1000 draw calls to 1
   const helper = new InstantiateHelper(viewer);
   helper.instantiateObjects(rootObject);
   ```

2. **Geometry Merging** (`src/core/helpers/MergeHelper.ts`)
   ```typescript
   // Merge meshes with same material
   const helper = new MergeHelper(viewer);
   helper.mergeObjects(rootObject, { deep: true });
   ```

3. **Frustum Culling** (`Viewer3D.ts:549`)
   ```typescript
   // Already implemented - automatically hides objects outside view
   viewer.frustrumCullingByModelBBox();
   ```

#### Issue 2: High Memory Usage

**Diagnosis:**
```javascript
// Monitor memory in DevTools
// Check for memory leaks after dispose operations
performance.memory.usedJSHeapSize
```

**Solutions:**

1. **Texture Compression**
   ```javascript
   // Use Draco compressed GLTF models
   // Already supported via DRACOLoader in Viewer3D.ts:716
   ```

2. **Level of Detail (LOD)**
   ```javascript
   // Not currently implemented - would add:
   const lod = new THREE.LOD();
   lod.addLevel(highDetailMesh, 0);
   lod.addLevel(mediumDetailMesh, 50);
   lod.addLevel(lowDetailMesh, 200);
   ```

3. **Proper Disposal**
   ```javascript
   // Ensure geometries/materials are disposed when removed
   geometry.dispose();
   material.dispose();
   texture.dispose();
   ```

#### Issue 3: Slow Rendering/Frame Rate

**Diagnosis:**
```javascript
// Use Stats.js panel (already integrated)
// Check FPS and MS per frame
```

**Solutions:**

1. **Disable Matrix Auto-Update** (`Constants.ts:6`)
   ```typescript
   // Already implemented globally
   export const matrixAutoUpdate = false;
   // Manual updates only when needed:
   object.updateMatrix();
   ```

2. **Optimize Post-Processing** (`Viewer3D.ts:73`)
   ```typescript
   // Disable expensive effects for large models:
   viewer.effectPass.SAO.enabled = false;
   viewer.effectPass.SSAO.enabled = false;
   viewer.effectPass.bloom.enabled = false;
   ```

3. **Shadow Quality Trade-off**
   ```javascript
   // Reduce shadow map size
   light.shadow.mapSize.width = 1024; // Instead of 2048 or 4096
   light.shadow.mapSize.height = 1024;
   ```

4. **On-Demand Rendering** (`RafHelper.ts`)
   ```typescript
   // Already implemented - only renders when needed
   // Reduces idle rendering overhead
   ```

#### Issue 4: Slow Model Loading

**Diagnosis:**
```javascript
// Time the loading process
console.time('modelLoad');
viewer.loadModel(url, format, options).then(() => {
  console.timeEnd('modelLoad');
});
```

**Solutions:**

1. **Progressive Loading**
   ```javascript
   // Load simplified version first, then stream details
   // Would implement using GLTF progressive loading
   ```

2. **Web Workers**
   ```javascript
   // Offload parsing to worker threads
   // Already supported for IFC via IFCLoader with WASM
   ```

3. **Caching**
   ```javascript
   // Cache parsed models in IndexedDB
   // Not currently implemented
   ```

### Systematic Debugging Process

```
1. Measure Baseline Performance
   ├─ FPS, draw calls, memory
   ├─ Model statistics (vertices, faces)
   └─ Time-to-interactive

2. Profile During Interaction
   ├─ Camera rotation/zoom
   ├─ Object selection
   └─ Tool usage (measure, section)

3. Identify Top Bottlenecks
   ├─ Chrome DevTools → Performance tab
   ├─ Look for long tasks (>50ms)
   └─ Check WebGL state changes

4. Apply Targeted Optimizations
   ├─ Start with highest impact
   ├─ Measure after each change
   └─ Iterate until performance acceptable

5. Validate Across Devices
   ├─ Test on low-end hardware
   ├─ Check mobile devices
   └─ Verify different browsers
```

### Code to Add for Enhanced Debugging

```typescript
// Add to Viewer3D.ts
class PerformanceMonitor {
  private frameTime: number[] = [];

  startMonitoring() {
    this.frameTime = [];

    const measureFrame = () => {
      const start = performance.now();

      // Render happens here
      this.viewer.render();

      const end = performance.now();
      this.frameTime.push(end - start);

      requestAnimationFrame(measureFrame);
    };

    measureFrame();
  }

  getMetrics() {
    const avg = this.frameTime.reduce((a, b) => a + b) / this.frameTime.length;
    const max = Math.max(...this.frameTime);
    const fps = 1000 / avg;

    return {
      avgFrameTime: avg.toFixed(2),
      maxFrameTime: max.toFixed(2),
      avgFPS: fps.toFixed(0),
      drawCalls: this.viewer.renderer.info.render.calls,
      triangles: this.viewer.renderer.info.render.triangles,
      memory: this.viewer.renderer.info.memory
    };
  }
}
```

---

## Question 2: We need to add a measurement tool - walk us through your approach

### Analysis of Existing Measurement Tool

The codebase already has a measurement tool (`src/core/measure/Measure.ts`) with:
- Distance measurement (polyline)
- Area measurement (polygon)
- Angle measurement (arc)

Let me walk through how I would add a **new measurement type** - for example, **Volume Measurement**.

### Approach for Adding Volume Measurement

#### Step 1: Requirements Analysis

**What do we need?**
- Measure the volume of a bounding box around selected objects
- Or: Measure volume of enclosed spaces (rooms)
- User should be able to:
  - Select objects to measure
  - See visual feedback (wireframe box)
  - See volume in appropriate units (m³, ft³)
  - Clear/reset measurement

#### Step 2: Architecture Design

**Follow existing pattern in `Measure.ts`:**

```typescript
// Measurement modes
export enum MeasureMode {
  Distance = 'distance',
  Area = 'area',
  Angle = 'angle',
  Volume = 'volume' // NEW
}

// Measurement data structure
interface VolumeMeasurement {
  mode: MeasureMode.Volume;
  objects: THREE.Object3D[];
  boundingBox: THREE.Box3;
  volume: number;
  visualization: THREE.LineSegments; // Wireframe box
  label: CSS2DObject;
}
```

#### Step 3: Implementation Plan

**File Structure:**
```
src/core/measure/
├── Measure.ts           # Main measurement controller (modify)
├── DistanceMeasure.ts   # Extract from Measure.ts (refactor)
├── AreaMeasure.ts       # Extract from Measure.ts (refactor)
├── AngleMeasure.ts      # Extract from Measure.ts (refactor)
└── VolumeMeasure.ts     # NEW - volume measurement
```

**Key Components:**

1. **User Interaction Flow**
   ```typescript
   // In VolumeMeasure.ts
   class VolumeMeasure {
     private viewer: Viewer3D;
     private selectedObjects: THREE.Object3D[] = [];
     private boundingBox: THREE.Box3;
     private boxHelper: THREE.Box3Helper;

     activate() {
       // Change cursor
       this.viewer.container.style.cursor = 'crosshair';

       // Enable object selection mode
       this.viewer.addEventListener('click', this.onObjectClick);

       // Listen for escape to cancel
       window.addEventListener('keydown', this.onKeyDown);
     }

     onObjectClick = (event: MouseEvent) => {
       const intersect = this.viewer.getIntersection(event);
       if (intersect) {
         this.selectedObjects.push(intersect.object);
         this.updateBoundingBox();
         this.updateVisualization();
         this.calculateVolume();
       }
     };

     updateBoundingBox() {
       this.boundingBox = new THREE.Box3();
       this.selectedObjects.forEach(obj => {
         const box = new THREE.Box3().setFromObject(obj);
         this.boundingBox.union(box);
       });
     }

     calculateVolume() {
       const size = new THREE.Vector3();
       this.boundingBox.getSize(size);

       const volume = size.x * size.y * size.z;

       // Convert units based on viewer settings
       const convertedVolume = this.viewer.convertUnit(
         volume,
         'cubic'
       );

       this.updateLabel(convertedVolume);
     }

     updateVisualization() {
       // Remove old helper
       if (this.boxHelper) {
         this.viewer.scene.remove(this.boxHelper);
       }

       // Create wireframe box
       this.boxHelper = new THREE.Box3Helper(
         this.boundingBox,
         0xff0000
       );
       this.viewer.scene.add(this.boxHelper);
     }

     updateLabel(volume: number) {
       const units = this.viewer.unit || 'm';
       const labelDiv = document.createElement('div');
       labelDiv.className = 'measure-label';
       labelDiv.textContent = `Volume: ${volume.toFixed(2)} ${units}³`;

       const label = new CSS2DObject(labelDiv);
       const center = new THREE.Vector3();
       this.boundingBox.getCenter(center);
       label.position.copy(center);

       this.viewer.scene.add(label);
     }

     deactivate() {
       // Clean up
       this.viewer.removeEventListener('click', this.onObjectClick);
       window.removeEventListener('keydown', this.onKeyDown);
       this.clear();
     }

     clear() {
       if (this.boxHelper) {
         this.viewer.scene.remove(this.boxHelper);
       }
       this.selectedObjects = [];
       // Remove labels
     }
   }
   ```

2. **Integration with UI** (Vue component)
   ```vue
   <!-- src/components/measure/MeasurePanel.vue -->
   <template>
     <div class="measure-panel">
       <button @click="setMode('distance')">Distance</button>
       <button @click="setMode('area')">Area</button>
       <button @click="setMode('angle')">Angle</button>
       <button @click="setMode('volume')">Volume</button> <!-- NEW -->

       <div v-if="currentMeasurement">
         <h3>Result</h3>
         <p>{{ currentMeasurement.result }}</p>
         <button @click="clear">Clear</button>
       </div>
     </div>
   </template>

   <script>
   export default {
     methods: {
       setMode(mode) {
         this.viewer.measureTool.setMode(mode);
       }
     }
   }
   </script>
   ```

3. **Visual Feedback**
   ```typescript
   // Add visual states
   enum MeasureState {
     Inactive,
     SelectingObjects,
     Measuring,
     Complete
   }

   // Provide user guidance
   showInstruction(state: MeasureState) {
     const messages = {
       SelectingObjects: 'Click objects to include in volume calculation',
       Measuring: 'Double-click to finish selection',
       Complete: 'Volume calculated. Click Clear to reset'
     };

     this.viewer.showMessage(messages[state]);
   }
   ```

#### Step 4: Testing Strategy

```typescript
// Unit tests
describe('VolumeMeasure', () => {
  it('should calculate volume of single box correctly', () => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(10, 10, 10)
    );

    const measure = new VolumeMeasure(viewer);
    measure.addObject(box);

    expect(measure.getVolume()).toBe(1000);
  });

  it('should handle multiple objects', () => {
    // Test combining multiple objects
  });

  it('should convert units correctly', () => {
    // Test m³ to ft³ conversion
  });
});
```

#### Step 5: Edge Cases to Handle

1. **Empty selection** - Show warning
2. **Degenerate geometry** - Handle zero-volume objects
3. **Nested objects** - Avoid double-counting
4. **Very large numbers** - Use scientific notation
5. **Unit conversion** - Support metric/imperial
6. **Performance** - Optimize for large models

### Alternative: Adding a Different Tool (e.g., Markup/Annotation)

If we needed **annotation/markup** instead:

```typescript
class AnnotationTool {
  createAnnotation(position: THREE.Vector3, text: string) {
    // Create 3D text label
    const sprite = this.createTextSprite(text);
    sprite.position.copy(position);

    // Add to scene
    this.viewer.scene.add(sprite);

    // Store annotation data
    this.annotations.push({
      id: generateId(),
      position,
      text,
      sprite,
      timestamp: Date.now(),
      author: this.viewer.currentUser
    });
  }

  // Export annotations to JSON
  exportAnnotations() {
    return JSON.stringify(
      this.annotations.map(a => ({
        position: a.position.toArray(),
        text: a.text,
        timestamp: a.timestamp
      }))
    );
  }

  // Import annotations from JSON
  importAnnotations(json: string) {
    const data = JSON.parse(json);
    data.forEach(a => {
      this.createAnnotation(
        new THREE.Vector3().fromArray(a.position),
        a.text
      );
    });
  }
}
```

### Summary: Key Principles

1. **Follow existing patterns** - Study `Measure.ts` architecture
2. **Separate concerns** - Keep measurement logic separate from visualization
3. **Reuse utilities** - Leverage existing raycasting, unit conversion
4. **User feedback** - Clear visual indicators and instructions
5. **Clean up properly** - Dispose of geometries, remove event listeners
6. **Make it testable** - Pure functions for calculations
7. **Document well** - JSDoc comments for API

---

## Question 3: How would you handle version control for BIM models?

### Understanding the Challenge

BIM models are:
- **Large binary files** (10MB to several GB)
- **Frequently updated** by multiple disciplines (architecture, structure, MEP)
- **Complex data** (geometry + metadata + relationships)
- **Linked to other models** (federated models)
- **Critical for coordination** (clash detection, change tracking)

Git is not ideal for large binary files because:
- Repo size grows rapidly (every version stored)
- No meaningful diffs for binary formats
- Slow clone/pull operations
- Merge conflicts are difficult to resolve

### Approach 1: Git LFS (Large File Storage)

**Best for:** Small to medium projects with occasional model updates

```bash
# Setup
git lfs install
git lfs track "*.ifc"
git lfs track "*.rvt"
git lfs track "*.nwd"
git add .gitattributes

# Usage
git add model.ifc
git commit -m "Update structural model - column sizing"
git push
```

**Implementation in this codebase:**

```javascript
// .gitattributes
*.ifc filter=lfs diff=lfs merge=lfs -text
*.rvt filter=lfs diff=lfs merge=lfs -text
*.nwd filter=lfs diff=lfs merge=lfs -text
*.fbx filter=lfs diff=lfs merge=lfs -text
*.glb filter=lfs diff=lfs merge=lfs -text

# Ignore large files in regular Git
models/*.ifc
models/*.rvt
```

**Pros:**
- Integrates with existing Git workflow
- Works with GitHub/GitLab/Bitbucket
- Pointers in Git, actual files on LFS server

**Cons:**
- Storage costs (GitHub LFS: $5/50GB/month)
- Still stores every version
- No semantic versioning of model content

### Approach 2: Separate Model Repository with Metadata Versioning

**Best for:** Large projects with frequent model updates

**Architecture:**

```
project-repo/              # Code repository (Git)
├── src/
├── config/
└── models/
    └── manifest.json      # Model metadata (versioned in Git)

model-storage/             # Separate storage (S3, Azure Blob, MinIO)
└── project-id/
    └── model-name/
        ├── v1/
        │   ├── model.ifc
        │   └── metadata.json
        ├── v2/
        └── v3/
```

**Manifest file (versioned in Git):**

```json
{
  "models": [
    {
      "id": "architectural-model",
      "name": "Main Building",
      "discipline": "architecture",
      "currentVersion": "v3",
      "format": "ifc",
      "url": "https://storage.example.com/project123/arch-v3.ifc",
      "checksum": "sha256:abc123...",
      "updatedAt": "2025-12-20T10:30:00Z",
      "updatedBy": "john@example.com",
      "changelog": "Added curtain wall details to east facade",
      "versions": [
        {
          "version": "v1",
          "url": "https://storage.example.com/project123/arch-v1.ifc",
          "checksum": "sha256:def456...",
          "createdAt": "2025-11-01T09:00:00Z"
        },
        {
          "version": "v2",
          "url": "https://storage.example.com/project123/arch-v2.ifc",
          "checksum": "sha256:ghi789...",
          "createdAt": "2025-11-15T14:20:00Z"
        }
      ]
    }
  ]
}
```

**Integration with Viewer:**

```typescript
// In ProjectManager.ts
class ModelVersionManager {
  async loadModelVersion(modelId: string, version?: string) {
    // Load manifest
    const manifest = await fetch('/models/manifest.json').then(r => r.json());

    // Find model
    const model = manifest.models.find(m => m.id === modelId);

    // Get specific version or latest
    const versionUrl = version
      ? model.versions.find(v => v.version === version)?.url
      : model.url;

    // Verify checksum
    const blob = await fetch(versionUrl).then(r => r.blob());
    const checksum = await this.calculateChecksum(blob);

    if (checksum !== model.checksum) {
      throw new Error('Model integrity check failed');
    }

    // Load into viewer
    return this.viewer.loadModel(versionUrl, model.format);
  }

  async compareVersions(modelId: string, v1: string, v2: string) {
    // Load both versions
    const model1 = await this.loadModelVersion(modelId, v1);
    const model2 = await this.loadModelVersion(modelId, v2);

    // Highlight differences (geometry changes)
    this.highlightChanges(model1, model2);
  }

  async calculateChecksum(blob: Blob): Promise<string> {
    const buffer = await blob.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return 'sha256:' + Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
```

**Workflow:**

```bash
# Designer updates model
1. Upload new model version to storage
2. Update manifest.json with new version
3. Git commit manifest.json
4. Git push

# Other team members
1. Git pull (gets updated manifest)
2. Viewer auto-downloads new model version
3. Option to compare with previous version
```

**Pros:**
- Efficient storage (can use cheaper blob storage)
- Fast Git operations (only metadata)
- Flexible versioning strategies
- Can implement cleanup policies (delete old versions)

**Cons:**
- More complex infrastructure
- Need separate storage service
- Manual sync between storage and Git

### Approach 3: Incremental/Delta-Based Versioning

**Best for:** Very large models with small incremental changes

**Concept:**
- Store full model at major versions (v1.0, v2.0)
- Store only deltas/patches for minor versions (v1.1, v1.2)

```typescript
interface ModelDelta {
  baseVersion: string;
  changes: {
    added: IFCElement[];
    modified: IFCElement[];
    deleted: string[]; // IDs
  };
  geometryPatches: ArrayBuffer; // Binary diff
}

class DeltaVersioning {
  async applyDelta(baseModel: Model, delta: ModelDelta): Promise<Model> {
    const newModel = baseModel.clone();

    // Apply changes
    delta.changes.added.forEach(elem => newModel.add(elem));
    delta.changes.modified.forEach(elem => newModel.update(elem));
    delta.changes.deleted.forEach(id => newModel.delete(id));

    return newModel;
  }

  async createDelta(v1: Model, v2: Model): Promise<ModelDelta> {
    // Compare models and extract differences
    const added = this.findAddedElements(v1, v2);
    const modified = this.findModifiedElements(v1, v2);
    const deleted = this.findDeletedElements(v1, v2);

    return {
      baseVersion: v1.version,
      changes: { added, modified, deleted },
      geometryPatches: this.createGeometryPatch(v1, v2)
    };
  }
}
```

**Storage:**
```
models/
├── arch-v1.0.ifc         # 500 MB (full)
├── arch-v1.1.delta       # 5 MB (patch)
├── arch-v1.2.delta       # 3 MB (patch)
├── arch-v2.0.ifc         # 520 MB (full)
└── arch-v2.1.delta       # 8 MB (patch)
```

### Approach 4: Database-Backed Model Repository

**Best for:** Enterprise projects with complex coordination needs

**Use a specialized BIM server:**
- **BIMserver.org** (open source)
- **Autodesk BIM 360 Docs**
- **Trimble Connect**
- **Custom solution with PostgreSQL + PostGIS**

**Schema design:**

```sql
-- Projects
CREATE TABLE projects (
  id UUID PRIMARY KEY,
  name VARCHAR(255),
  created_at TIMESTAMP
);

-- Models
CREATE TABLE models (
  id UUID PRIMARY KEY,
  project_id UUID REFERENCES projects(id),
  name VARCHAR(255),
  discipline VARCHAR(50), -- architecture, structure, mep
  format VARCHAR(10) -- ifc, rvt, etc
);

-- Model Versions
CREATE TABLE model_versions (
  id UUID PRIMARY KEY,
  model_id UUID REFERENCES models(id),
  version_number INTEGER,
  storage_url TEXT,
  checksum VARCHAR(64),
  file_size BIGINT,
  uploaded_by VARCHAR(255),
  uploaded_at TIMESTAMP,
  changelog TEXT,
  metadata JSONB -- IFC schema version, software, etc.
);

-- Model Elements (extracted from IFC)
CREATE TABLE model_elements (
  id UUID PRIMARY KEY,
  version_id UUID REFERENCES model_versions(id),
  ifc_id VARCHAR(50),
  ifc_type VARCHAR(50), -- IfcWall, IfcColumn, etc.
  geometry GEOMETRY(PolyhedralSurfaceZ, 4326), -- PostGIS
  properties JSONB,
  parent_id UUID REFERENCES model_elements(id)
);

-- Change Tracking
CREATE TABLE model_changes (
  id UUID PRIMARY KEY,
  from_version_id UUID REFERENCES model_versions(id),
  to_version_id UUID REFERENCES model_versions(id),
  element_id UUID REFERENCES model_elements(id),
  change_type VARCHAR(20), -- added, modified, deleted, moved
  change_details JSONB,
  detected_at TIMESTAMP
);
```

**Integration:**

```typescript
// API client
class BIMRepositoryClient {
  async uploadModelVersion(
    projectId: string,
    modelId: string,
    file: File,
    changelog: string
  ) {
    // 1. Upload file to storage
    const storageUrl = await this.uploadToStorage(file);

    // 2. Parse IFC and extract elements
    const elements = await this.parseIFC(file);

    // 3. Create version record
    const version = await this.api.post('/model-versions', {
      modelId,
      storageUrl,
      checksum: await this.calculateChecksum(file),
      fileSize: file.size,
      changelog,
      metadata: {
        ifcSchemaVersion: elements.schemaVersion,
        software: elements.createdBy
      }
    });

    // 4. Store elements in database
    await this.api.post('/model-elements/bulk', {
      versionId: version.id,
      elements
    });

    // 5. Detect changes from previous version
    if (previousVersion) {
      const changes = await this.detectChanges(previousVersion.id, version.id);
      await this.api.post('/model-changes/bulk', changes);
    }

    return version;
  }

  async getChanges(fromVersion: string, toVersion: string) {
    return this.api.get(`/model-changes`, {
      params: { fromVersion, toVersion }
    });
  }

  async visualizeChanges(changes: ModelChange[]) {
    changes.forEach(change => {
      const element = this.viewer.findElement(change.elementId);

      switch (change.changeType) {
        case 'added':
          element.material = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
          break;
        case 'modified':
          element.material = new THREE.MeshBasicMaterial({ color: 0xffff00 });
          break;
        case 'deleted':
          element.material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
          element.material.transparent = true;
          element.material.opacity = 0.3;
          break;
      }
    });
  }
}
```

### Recommended Hybrid Approach

**For this BIM viewer project, I recommend:**

```
1. Git (code) + Git LFS (sample models) + Cloud Storage (production models)

   Git Repository:
   ├── src/                    # Application code (Git)
   ├── public/
   │   └── samples/            # Small sample models (Git LFS)
   └── config/
       └── models.json         # Model manifest (Git)

   Cloud Storage (S3/Azure):
   └── projects/
       └── {project-id}/
           └── models/
               ├── arch/
               │   ├── v1.ifc
               │   ├── v2.ifc
               │   └── current.ifc
               └── struct/
                   └── ...
```

**Implementation:**

```typescript
// config/models.json (in Git)
{
  "repository": "https://storage.example.com",
  "projects": {
    "project-123": {
      "models": {
        "architectural": {
          "current": "v3",
          "path": "projects/project-123/models/arch/v3.ifc",
          "checksum": "sha256:...",
          "size": 524288000,
          "updated": "2025-12-20T10:00:00Z"
        }
      }
    }
  }
}

// src/services/ModelRepository.ts
export class ModelRepository {
  private storage: CloudStorage; // S3, Azure, MinIO
  private cache: LocalForage; // IndexedDB cache

  async loadModel(projectId: string, modelName: string, version?: string) {
    // 1. Load manifest from Git
    const manifest = await this.loadManifest();
    const modelInfo = manifest.projects[projectId].models[modelName];

    // 2. Check local cache
    const cacheKey = `${projectId}:${modelName}:${version || modelInfo.current}`;
    let modelData = await this.cache.getItem(cacheKey);

    if (modelData) {
      console.log('Loaded from cache');
      return this.viewer.loadModelFromBlob(modelData);
    }

    // 3. Download from cloud storage
    const url = `${manifest.repository}/${modelInfo.path}`;
    const response = await fetch(url);
    modelData = await response.blob();

    // 4. Verify integrity
    const checksum = await this.calculateChecksum(modelData);
    if (checksum !== modelInfo.checksum) {
      throw new Error('Model integrity check failed');
    }

    // 5. Cache locally
    await this.cache.setItem(cacheKey, modelData);

    // 6. Load into viewer
    return this.viewer.loadModelFromBlob(modelData);
  }

  async uploadModelVersion(
    projectId: string,
    modelName: string,
    file: File,
    metadata: ModelMetadata
  ) {
    // 1. Upload to cloud storage
    const version = `v${Date.now()}`;
    const path = `projects/${projectId}/models/${modelName}/${version}.ifc`;
    await this.storage.upload(path, file);

    // 2. Update manifest
    const manifest = await this.loadManifest();
    const modelEntry = manifest.projects[projectId].models[modelName];

    modelEntry.versions = modelEntry.versions || [];
    modelEntry.versions.push({
      version,
      path,
      checksum: await this.calculateChecksum(file),
      size: file.size,
      uploaded: new Date().toISOString(),
      ...metadata
    });

    modelEntry.current = version;
    modelEntry.path = path;

    // 3. Commit manifest to Git
    await this.saveManifest(manifest);

    return { version, path };
  }
}
```

### Summary: Best Practices

1. **Never version large binaries directly in Git** - Use Git LFS or external storage
2. **Version metadata in Git** - Model manifests, configurations, changelogs
3. **Use checksums** - Verify model integrity (SHA-256)
4. **Implement caching** - Cache models locally (IndexedDB, localStorage)
5. **Track changes semantically** - Store what changed, not just file versions
6. **Support comparison** - Show visual diffs between versions
7. **Clean up old versions** - Implement retention policies
8. **Lock during editing** - Prevent concurrent modifications
9. **Federated models** - Version linked models together (model sets)
10. **Audit trail** - Track who changed what and when

---

## Additional Discussion Points

### Performance Optimization Trade-offs

- **Instancing vs. Merging**: When to use each?
  - Instancing: Identical geometry, need individual selection
  - Merging: Static geometry, no interaction needed

- **Quality vs. Performance**: Shadow maps, AA, bloom effects
  - Can toggle via dat.GUI for user preference

- **Memory vs. Draw Calls**: LOD systems
  - Trade memory (multiple geometry versions) for FPS

### Measurement Tool Extensions

- **Clash detection**: Intersection between objects
- **Clearance checking**: Minimum distance between objects
- **Path measurement**: Follow pipes/ducts
- **Coordination**: Export measurements to BCF format

### Version Control Advanced Topics

- **Federated models**: Multiple disciplines, one coordination model
- **Change detection**: Automatic diff between versions
- **Approval workflows**: Review before version promotion
- **Branching strategies**: Design alternatives, what-if scenarios
- **Rollback procedures**: Revert to previous versions
- **Conflict resolution**: When two people modify same element

---

**Final Tips for Interview:**

1. **Show system thinking** - Consider the full pipeline, not just code
2. **Discuss trade-offs** - Every solution has pros/cons
3. **Reference real tools** - Mention industry standards (Navisworks, BIM 360)
4. **Ask clarifying questions** - "What's the typical model size?" "How many concurrent users?"
5. **Think about users** - Architects, engineers, contractors have different needs
6. **Scale considerations** - What works for 10 models vs. 10,000 models
7. **Security & permissions** - Who can view/edit which models?
8. **Integration** - How does this fit with existing BIM workflows?

Good luck with your interview!
