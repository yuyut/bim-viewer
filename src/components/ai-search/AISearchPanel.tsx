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
import { EnhancedBimAIAgent, ClaudeConfig, AdvancedSearchResult } from "../../core/ai/EnhancedBimAIAgent";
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

  private aiAgent: EnhancedBimAIAgent | null = null;
  private searchQuery = "";
  private searchResults: AdvancedSearchResult[] = [];
  private selectedResultIndex = -1;
  private isSearching = false;
  private isIndexing = false;
  private indexProgress = 0;
  private visible = false;
  private searchMode: 'ai' | 'smart' | 'basic' = 'smart';
  private fuzzyMatch = true;
  private maxResults = 50;
  private minScore = 0.1;
  private statistics: any = null;

  // Claude AI Configuration
  private claudeApiKey = "";
  private claudeEnabled = false;
  private showApiKeyDialog = false;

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

    // Check if Claude API key is stored in localStorage
    const savedApiKey = localStorage.getItem('claudeApiKey');
    if (savedApiKey) {
      this.claudeApiKey = savedApiKey;
      this.claudeEnabled = true;
    }

    // Initialize Enhanced AI Agent with Claude config
    const claudeConfig: ClaudeConfig | undefined = this.claudeEnabled ? {
      apiKey: this.claudeApiKey,
      model: 'claude-3-5-sonnet-20241022',
      temperature: 0.7,
      maxTokens: 1024
    } : undefined;

    this.aiAgent = new EnhancedBimAIAgent(this.viewer.scene, claudeConfig);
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

      // Index elements with relationships
      await this.aiAgent.indexElementsWithRelationships(objects);

      // Get statistics
      this.statistics = this.aiAgent.getEnhancedStatistics();
      console.log("[AISearchPanel] Indexing complete:", this.statistics);

      this.indexProgress = 100;

      // Show success message
      const message = this.statistics.claudeAIEnabled
        ? `Successfully indexed ${this.statistics.totalElements} elements with ${this.statistics.totalRelationships} relationships. Claude AI enabled!`
        : `Successfully indexed ${this.statistics.totalElements} elements with ${this.statistics.totalRelationships} relationships`;

      this.$message({
        message,
        type: 'success',
        duration: 3000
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

      let results: AdvancedSearchResult[];

      if (this.searchMode === 'ai' && this.claudeEnabled) {
        // Use Claude AI-powered search
        results = await this.aiAgent.aiSearch(this.searchQuery, options);
      } else if (this.searchMode === 'smart') {
        results = this.aiAgent.smartSearch(this.searchQuery, options) as AdvancedSearchResult[];
      } else {
        results = this.aiAgent.search(this.searchQuery, options) as AdvancedSearchResult[];
      }

      this.searchResults = results;
      this.selectedResultIndex = -1;

      console.log(`[AISearchPanel] Found ${results.length} results for "${this.searchQuery}"`);
    } catch (error) {
      console.error("[AISearchPanel] Search failed:", error);
      this.$message({
        message: `Search failed: ${error}`,
        type: 'error'
      });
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
    const modes: Array<'ai' | 'smart' | 'basic'> = this.claudeEnabled
      ? ['ai', 'smart', 'basic']
      : ['smart', 'basic'];

    const currentIndex = modes.indexOf(this.searchMode);
    const nextIndex = (currentIndex + 1) % modes.length;
    this.searchMode = modes[nextIndex];

    if (this.searchQuery) {
      this.performSearch();
    }
  }

  /**
   * Save Claude API key
   */
  private saveClaudeApiKey() {
    if (!this.claudeApiKey || this.claudeApiKey.trim().length === 0) {
      this.$message({
        message: 'Please enter a valid Claude API key',
        type: 'warning'
      });
      return;
    }

    // Save to localStorage
    localStorage.setItem('claudeApiKey', this.claudeApiKey);
    this.claudeEnabled = true;
    this.showApiKeyDialog = false;

    // Reinitialize agent with Claude config
    this.initializeAIAgent();
    this.performIndexing();

    this.$message({
      message: 'Claude AI enabled! AI search mode is now available.',
      type: 'success',
      duration: 3000
    });
  }

  /**
   * Clear Claude API key
   */
  private clearClaudeApiKey() {
    localStorage.removeItem('claudeApiKey');
    this.claudeApiKey = "";
    this.claudeEnabled = false;
    this.showApiKeyDialog = false;

    // Switch to smart mode if currently in AI mode
    if (this.searchMode === 'ai') {
      this.searchMode = 'smart';
    }

    // Reinitialize agent without Claude
    this.initializeAIAgent();

    this.$message({
      message: 'Claude AI disabled',
      type: 'info'
    });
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
  private renderResultItem(result: AdvancedSearchResult, index: number) {
    const element = result.element;
    const isSelected = index === this.selectedResultIndex;
    const hasAIInsights = result.aiInsights && Object.keys(result.aiInsights).length > 0;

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
        {hasAIInsights && (
          <div class={styles.aiInsights}>
            {result.aiInsights!.summary && (
              <div class={styles.aiInsightItem}>
                <i class="el-icon-info" /> {result.aiInsights!.summary}
              </div>
            )}
            {result.aiInsights!.relevanceExplanation && (
              <div class={styles.aiInsightItem}>
                <i class="el-icon-question" /> {result.aiInsights!.relevanceExplanation}
              </div>
            )}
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
              <el-tooltip content={`Search Mode: ${this.searchMode === 'ai' ? 'AI (Claude)' : this.searchMode === 'smart' ? 'Smart (NLP)' : 'Basic'}`}>
                <el-button
                  size="mini"
                  type={this.searchMode === 'ai' ? 'success' : this.searchMode === 'smart' ? 'primary' : 'default'}
                  onClick={this.toggleSearchMode}
                >
                  <i class={this.searchMode === 'ai' ? 'el-icon-cpu' : 'el-icon-magic-stick'} />
                  {this.searchMode === 'ai' ? ' AI' : this.searchMode === 'smart' ? ' Smart' : ' Basic'}
                </el-button>
              </el-tooltip>
              <el-checkbox v-model={this.fuzzyMatch} size="mini">
                Fuzzy Match
              </el-checkbox>
              <el-button
                size="mini"
                icon={this.claudeEnabled ? 'el-icon-circle-check' : 'el-icon-setting'}
                type={this.claudeEnabled ? 'success' : 'default'}
                onClick={() => this.showApiKeyDialog = true}
              >
                {this.claudeEnabled ? 'Claude ✓' : 'Setup Claude'}
              </el-button>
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
              <div class={styles.searchModes}>
                <p><strong>Search Modes:</strong></p>
                <ul>
                  {this.claudeEnabled && <li><strong>AI Mode:</strong> Uses Claude AI for advanced understanding and insights</li>}
                  <li><strong>Smart Mode:</strong> Semantic parsing with fuzzy matching</li>
                  <li><strong>Basic Mode:</strong> Simple keyword-based search</li>
                </ul>
              </div>
              {!this.claudeEnabled && (
                <div class={styles.claudePromo}>
                  <i class="el-icon-info" />
                  <p>Enable Claude AI for enhanced search with AI-generated insights!</p>
                  <el-button size="small" type="primary" onClick={() => this.showApiKeyDialog = true}>
                    Setup Claude AI
                  </el-button>
                </div>
              )}
            </div>
          )}
        </div>
      )
    };

    return (
      <div>
        <BasePanel
          ref="aiSearchPanel"
          class={styles.aiSearchPanel}
          v-show={this.visible}
          onClose={this.close}
          {...{ scopedSlots }}
        />

        {/* Claude API Key Dialog */}
        <el-dialog
          title="Configure Claude AI"
          visible={this.showApiKeyDialog}
          width="500px"
          on={{ 'update:visible': (val: boolean) => { this.showApiKeyDialog = val } }}
        >
          <div class={styles.apiKeyDialog}>
            <p>Enter your Anthropic Claude API key to enable AI-powered search:</p>
            <el-input
              v-model={this.claudeApiKey}
              placeholder="sk-ant-..."
              type="password"
              show-password
              clearable
            />
            <p class={styles.apiKeyNote}>
              Your API key is stored locally in your browser and never sent to our servers.
              Get your API key from <a href="https://console.anthropic.com/" target="_blank">Anthropic Console</a>
            </p>
            {this.claudeEnabled && (
              <el-alert
                title="Claude AI is currently enabled"
                type="success"
                closable={false}
                show-icon
              />
            )}
          </div>
          <span slot="footer">
            {this.claudeEnabled && (
              <el-button onClick={this.clearClaudeApiKey}>
                Disable
              </el-button>
            )}
            <el-button onClick={() => this.showApiKeyDialog = false}>
              Cancel
            </el-button>
            <el-button type="primary" onClick={this.saveClaudeApiKey}>
              Save & Enable
            </el-button>
          </span>
        </el-dialog>
      </div>
    );
  }
}
