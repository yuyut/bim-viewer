/**
 * AI Search Panel Component
 *
 * Provides an intelligent search interface for BIM elements with:
 * - Natural language query processing
 * - Real-time search results
 * - 3D element highlighting and camera focusing
 * - Performance-optimized for large models
 *
 * This component demonstrates:
 * - Modern TypeScript/Vue development
 * - Integration with 3D visualization
 * - UX design for complex technical tools
 */

import { Component, Prop, Vue, Watch } from "vue-property-decorator";
import { VNode } from "vue/types/umd";
import * as THREE from "three";
import BasePanel from "@/components/base-panel/BasePanel";
import Viewer3D from "../../core/Viewer3D";
import { BimAIAgent, SearchResult, SearchOptions } from "../../core/ai/BimAIAgent";
import Viewer3DUtils from "../../core/utils/Viewer3DUtils";
import store, { Types } from "@/store";
import styles from "./AISearchPanel.module.scss";

export interface AISearchPanelProps {
  viewer: Viewer3D | undefined;
}

/**
 * AI Search Panel Component
 */
@Component
export default class AISearchPanel extends Vue {
  @Prop({ required: true }) viewer!: AISearchPanelProps["viewer"];

  private aiAgent: BimAIAgent | null = null;
  private searchQuery = "";
  private searchResults: SearchResult[] = [];
  private selectedResultIndex = -1;
  private isSearching = false;
  private isIndexing = false;
  private indexProgress = 0;
  private visible = false;
  private searchMode: 'smart' | 'basic' = 'smart';
  private fuzzyMatch = true;
  private maxResults = 50;
  private minScore = 0.1;
  private statistics: any = null;

  // Debounce timer for search
  private searchDebounceTimer?: number;

  mounted() {
    this.initializeAIAgent();

    // Listen for visibility changes
    this.visible = this.$store.getters.getShowAISearch || false;

    // Auto-index when viewer is ready
    if (this.viewer && this.viewer.scene) {
      this.performIndexing();
    }
  }

  beforeDestroy() {
    if (this.aiAgent) {
      this.aiAgent.clear();
    }
    this.clearSearchDebounce();
  }

  @Watch("searchQuery")
  onSearchQueryChanged(newQuery: string) {
    this.clearSearchDebounce();

    if (!newQuery || newQuery.trim().length === 0) {
      this.searchResults = [];
      this.selectedResultIndex = -1;
      return;
    }

    // Debounce search for performance
    this.searchDebounceTimer = window.setTimeout(() => {
      this.performSearch();
    }, 300);
  }

  @Watch("viewer")
  onViewerChanged() {
    if (this.viewer && this.viewer.scene) {
      this.initializeAIAgent();
      this.performIndexing();
    }
  }

  /**
   * Gets visibility of AI Search Panel
   */
  get showAISearch() {
    return this.$store.getters.getShowAISearch;
  }

  /**
   * Initialize the AI Agent
   */
  private initializeAIAgent() {
    if (!this.viewer || !this.viewer.scene) {
      return;
    }

    this.aiAgent = new BimAIAgent(this.viewer.scene);
  }

  /**
   * Perform indexing of BIM elements
   */
  private async performIndexing() {
    if (!this.aiAgent || !this.viewer || this.isIndexing) {
      return;
    }

    this.isIndexing = true;
    this.indexProgress = 0;

    try {
      const modelUuids = Object.values(this.viewer.loadedModels).map(obj => obj.uuid);
      const objects: THREE.Object3D[] = [];

      // Collect all objects
      this.viewer.scene?.traverse((obj) => {
        if (modelUuids.includes(obj.uuid)) {
          objects.push(obj);
        }
      });

      // Index elements
      await this.aiAgent.indexElements(objects);

      // Get statistics
      this.statistics = this.aiAgent.getStatistics();
      console.log("[AISearchPanel] Indexing complete:", this.statistics);

      this.indexProgress = 100;

      // Show success message
      this.$message({
        message: `Successfully indexed ${this.statistics.totalElements} elements`,
        type: 'success',
        duration: 2000
      });
    } catch (error) {
      console.error("[AISearchPanel] Indexing failed:", error);
      this.$message({
        message: 'Failed to index BIM elements',
        type: 'error'
      });
    } finally {
      this.isIndexing = false;
    }
  }

  /**
   * Perform search
   */
  private async performSearch() {
    if (!this.aiAgent || !this.searchQuery) {
      return;
    }

    this.isSearching = true;

    try {
      const options: SearchOptions = {
        fuzzyMatch: this.fuzzyMatch,
        maxResults: this.maxResults,
        minScore: this.minScore,
        searchInProperties: true,
        highlightResults: false
      };

      const results = this.searchMode === 'smart'
        ? this.aiAgent.smartSearch(this.searchQuery, options)
        : this.aiAgent.search(this.searchQuery, options);

      this.searchResults = results;
      this.selectedResultIndex = -1;

      console.log(`[AISearchPanel] Found ${results.length} results for "${this.searchQuery}"`);
    } catch (error) {
      console.error("[AISearchPanel] Search failed:", error);
    } finally {
      this.isSearching = false;
    }
  }

  /**
   * Handle result selection
   */
  private selectResult(index: number) {
    if (index < 0 || index >= this.searchResults.length) {
      return;
    }

    this.selectedResultIndex = index;
    const result = this.searchResults[index];

    if (this.viewer) {
      // Highlight the element
      this.highlightElement(result);

      // Focus camera on the element
      this.focusOnElement(result);
    }
  }

  /**
   * Highlight an element in the 3D view
   */
  private highlightElement(result: SearchResult) {
    if (!this.viewer) return;

    const object = result.element.object;

    // Select the object (this will highlight it)
    this.viewer.selectObject(object, undefined, false);

    // Twinkle effect for visibility
    Viewer3DUtils.twinkle(object);
  }

  /**
   * Focus camera on an element
   */
  private focusOnElement(result: SearchResult) {
    if (!this.viewer || !this.viewer.camera) return;

    const object = result.element.object;
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();

    Viewer3DUtils.getCameraPositionByObjects([object], this.viewer.camera, eye, look);
    this.viewer.flyTo(eye, look);
  }

  /**
   * Highlight all results
   */
  private highlightAllResults() {
    if (!this.viewer || this.searchResults.length === 0) {
      return;
    }

    // Create a list of all result objects
    const objects = this.searchResults.map(r => r.element.object);

    // Set opacity for non-matching objects
    this.viewer.addOrRemoveObjectOpacity(true, 0.2);

    // Highlight all matching objects
    objects.forEach(obj => {
      if (obj instanceof THREE.Mesh) {
        // Optionally highlight with a different material
        Viewer3DUtils.twinkle(obj);
      }
    });
  }

  /**
   * Clear all highlights
   */
  private clearHighlights() {
    if (!this.viewer) return;

    this.viewer.clearSelection();
    this.viewer.addOrRemoveObjectOpacity(false);
  }

  /**
   * Clear search
   */
  private clearSearch() {
    this.searchQuery = "";
    this.searchResults = [];
    this.selectedResultIndex = -1;
    this.clearHighlights();
  }

  /**
   * Toggle search mode
   */
  private toggleSearchMode() {
    this.searchMode = this.searchMode === 'smart' ? 'basic' : 'smart';
    if (this.searchQuery) {
      this.performSearch();
    }
  }

  /**
   * Re-index elements
   */
  private reIndex() {
    if (this.aiAgent) {
      this.aiAgent.clear();
    }
    this.performIndexing();
  }

  /**
   * Clear search debounce timer
   */
  private clearSearchDebounce() {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = undefined;
    }
  }

  /**
   * Close panel
   */
  private close() {
    this.visible = false;
    store.commit(Types.MUTATION_SHOW_AI_SEARCH, false);
    this.clearSearch();
  }

  /**
   * Format score as percentage
   */
  private formatScore(score: number): string {
    return `${(score * 100).toFixed(0)}%`;
  }

  /**
   * Get relevance class for styling
   */
  private getRelevanceClass(score: number): string {
    if (score >= 0.7) return 'high-relevance';
    if (score >= 0.4) return 'medium-relevance';
    return 'low-relevance';
  }

  /**
   * Render search result item
   */
  private renderResultItem(result: SearchResult, index: number) {
    const element = result.element;
    const isSelected = index === this.selectedResultIndex;

    return (
      <div
        class={{
          [styles.resultItem]: true,
          [styles.selected]: isSelected,
          [this.getRelevanceClass(result.score)]: true
        }}
        onClick={() => this.selectResult(index)}
      >
        <div class={styles.resultHeader}>
          <span class={styles.resultName}>{element.name || element.uuid.substring(0, 8)}</span>
          <span class={styles.resultScore}>{this.formatScore(result.score)}</span>
        </div>
        <div class={styles.resultDetails}>
          <span class={styles.resultType}>{element.type}</span>
          {element.ifcType && <span class={styles.resultIfcType}>{element.ifcType}</span>}
          {element.level && <span class={styles.resultLevel}>Level: {element.level}</span>}
        </div>
        {result.matchedProperties.length > 0 && (
          <div class={styles.resultMatches}>
            <span class={styles.matchLabel}>Matched:</span>
            {result.matchedProperties.slice(0, 3).map(prop => (
              <span class={styles.matchTag}>{prop}</span>
            ))}
          </div>
        )}
      </div>
    );
  }

  /**
   * Render component
   */
  protected render(): VNode {
    const title = (
      <div class={styles.header}>
        <span>AI BIM Search</span>
        {this.statistics && (
          <span class={styles.stats}>
            {this.statistics.totalElements} elements indexed
          </span>
        )}
      </div>
    );

    const scopedSlots = {
      header: () => title,
      content: () => (
        <div class={styles.content}>
          {/* Search Input */}
          <div class={styles.searchSection}>
            <el-input
              v-model={this.searchQuery}
              placeholder="Search BIM elements... (e.g., 'all walls on level 2')"
              prefix-icon="el-icon-search"
              clearable
              size="medium"
              class={styles.searchInput}
            />
            <div class={styles.searchOptions}>
              <el-tooltip content={`Search Mode: ${this.searchMode === 'smart' ? 'Smart (NLP)' : 'Basic'}`}>
                <el-button
                  size="mini"
                  type={this.searchMode === 'smart' ? 'primary' : 'default'}
                  onClick={this.toggleSearchMode}
                >
                  <i class="el-icon-magic-stick" /> {this.searchMode === 'smart' ? 'Smart' : 'Basic'}
                </el-button>
              </el-tooltip>
              <el-checkbox v-model={this.fuzzyMatch} size="mini">
                Fuzzy Match
              </el-checkbox>
              <el-button
                size="mini"
                icon="el-icon-refresh"
                onClick={this.reIndex}
                loading={this.isIndexing}
              >
                Re-index
              </el-button>
            </div>
          </div>

          {/* Indexing Progress */}
          {this.isIndexing && (
            <div class={styles.indexingSection}>
              <el-progress percentage={this.indexProgress} status="success" />
              <span>Indexing BIM elements...</span>
            </div>
          )}

          {/* Search Results */}
          {this.searchResults.length > 0 && (
            <div class={styles.resultsSection}>
              <div class={styles.resultsHeader}>
                <span class={styles.resultsCount}>
                  {this.searchResults.length} results found
                </span>
                <div class={styles.resultsActions}>
                  <el-button
                    size="mini"
                    onClick={this.highlightAllResults}
                  >
                    Highlight All
                  </el-button>
                  <el-button
                    size="mini"
                    onClick={this.clearHighlights}
                  >
                    Clear
                  </el-button>
                </div>
              </div>
              <div class={styles.resultsList}>
                {this.searchResults.map((result, index) => this.renderResultItem(result, index))}
              </div>
            </div>
          )}

          {/* Empty State */}
          {!this.isSearching && this.searchQuery && this.searchResults.length === 0 && (
            <div class={styles.emptyState}>
              <i class="el-icon-search" />
              <p>No results found for "{this.searchQuery}"</p>
              <p class={styles.emptyHint}>
                Try different keywords or enable fuzzy matching
              </p>
            </div>
          )}

          {/* Instructions */}
          {!this.searchQuery && !this.isIndexing && (
            <div class={styles.instructions}>
              <h4>AI-Powered BIM Search</h4>
              <p>Search for BIM elements using natural language:</p>
              <ul>
                <li>"walls on level 2"</li>
                <li>"all doors"</li>
                <li>"windows in living room"</li>
                <li>"structural beams"</li>
              </ul>
              <p class={styles.instructionsNote}>
                Smart mode uses AI to understand your query context
              </p>
            </div>
          )}
        </div>
      )
    };

    return (
      <BasePanel
        ref="aiSearchPanel"
        class={styles.aiSearchPanel}
        v-show={this.visible}
        onClose={this.close}
        {...{ scopedSlots }}
      />
    );
  }
}
