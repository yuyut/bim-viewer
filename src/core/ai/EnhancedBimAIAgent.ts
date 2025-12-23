/**
 * Enhanced BIM AI Agent with OpenAI Integration
 *
 * Combines the browser-based search from BimAIAgent with advanced AI capabilities
 * inspired by the ifcproject repository's OpenAI integration.
 *
 * Key Enhancements:
 * - OpenAI integration for advanced natural language understanding
 * - Relationship-aware search (aggregates, connections, voids)
 * - Enhanced IFC property extraction
 * - Graph-based element relationships
 * - Context-aware query generation
 */

import * as THREE from "three";
import { BimAIAgent, BIMElement, SearchResult, SearchOptions } from "./BimAIAgent";

/**
 * Enhanced element with relationship data
 */
export interface EnhancedBIMElement extends BIMElement {
  // Relationships from ifcproject approach
  relationships?: {
    aggregates?: string[]; // Parent-child containment
    connectedTo?: string[]; // Element connections
    voids?: string[]; // Opening/void relationships
  };

  // Material information (from ifcproject)
  materials?: {
    name?: string;
    layerSet?: string[];
    manufacturer?: string;
  };

  // Additional IFC properties
  propertySets?: Map<string, Map<string, any>>; // PropertySet -> Property -> Value
  globalId?: string; // IFC GlobalId
}

/**
 * Claude AI (Anthropic) query configuration
 */
export interface ClaudeConfig {
  apiKey: string;
  model?: string; // Default: 'claude-3-5-sonnet-20241022' or 'claude-3-5-haiku-20241022'
  endpoint?: string; // Optional custom endpoint
  temperature?: number; // Default: 0.7
  maxTokens?: number; // Default: 1024
}

/**
 * Advanced query result with AI-generated insights
 */
export interface AdvancedSearchResult extends SearchResult {
  element: EnhancedBIMElement;
  aiInsights?: {
    summary?: string; // AI-generated summary of the element
    relationships?: string; // Description of element relationships
    relevanceExplanation?: string; // Why this element matched
  };
}

/**
 * Enhanced BIM AI Agent with Claude AI capabilities
 */
export class EnhancedBimAIAgent extends BimAIAgent {
  private claudeConfig?: ClaudeConfig;
  private relationshipIndex: Map<string, Set<string>> = new Map(); // elementUuid -> related element UUIDs

  constructor(scene?: THREE.Scene, claudeConfig?: ClaudeConfig) {
    super(scene);
    this.claudeConfig = claudeConfig;
  }

  /**
   * Enhanced indexing with relationship extraction
   */
  async indexElementsWithRelationships(objects: THREE.Object3D[]): Promise<void> {
    // First, do the basic indexing
    await this.indexElements(objects);

    // Then, build relationship index
    this.buildRelationshipIndex(objects);
  }

  /**
   * Build relationship index from object hierarchy
   */
  private buildRelationshipIndex(objects: THREE.Object3D[]): void {
    this.relationshipIndex.clear();

    objects.forEach(obj => {
      this.extractRelationships(obj);
    });
  }

  /**
   * Extract relationships from an object
   */
  private extractRelationships(obj: THREE.Object3D): void {
    const uuid = obj.uuid;

    // Aggregate relationships (parent-child)
    if (obj.parent && obj.parent.type !== 'Scene') {
      this.addRelationship(uuid, obj.parent.uuid, 'aggregates');
    }

    // Children relationships
    obj.children.forEach(child => {
      if (child.type !== 'Scene') {
        this.addRelationship(uuid, child.uuid, 'aggregates');
      }
    });

    // Spatial relationships (proximity-based connections)
    // This is a simplified version - could be enhanced with actual geometric analysis
    const position = new THREE.Vector3();
    obj.getWorldPosition(position);

    // Store position for potential spatial queries
    if (!this.relationshipIndex.has(`position_${uuid}`)) {
      this.relationshipIndex.set(`position_${uuid}`, new Set([
        `${position.x},${position.y},${position.z}`
      ]));
    }
  }

  /**
   * Add a relationship between two elements
   */
  private addRelationship(fromUuid: string, toUuid: string, type: string): void {
    const key = `${type}_${fromUuid}`;
    if (!this.relationshipIndex.has(key)) {
      this.relationshipIndex.set(key, new Set());
    }
    this.relationshipIndex.get(key)!.add(toUuid);
  }

  /**
   * Get related elements
   */
  getRelatedElements(uuid: string, relationshipType?: string): BIMElement[] {
    const results: BIMElement[] = [];
    const prefix = relationshipType ? `${relationshipType}_${uuid}` : uuid;

    this.relationshipIndex.forEach((uuids, key) => {
      if (key.startsWith(prefix) || key.endsWith(uuid)) {
        uuids.forEach(relatedUuid => {
          const element = this.getElement(relatedUuid);
          if (element) {
            results.push(element);
          }
        });
      }
    });

    return results;
  }

  /**
   * Claude AI-powered natural language search
   * Inspired by ifcproject's openai_handler.py but using Anthropic's Claude
   */
  async aiSearch(query: string, options: SearchOptions = {}): Promise<AdvancedSearchResult[]> {
    if (!this.claudeConfig) {
      // Fallback to regular smart search if Claude not configured
      console.warn('[EnhancedBimAIAgent] Claude AI not configured, using fallback search');
      return this.smartSearch(query, options) as AdvancedSearchResult[];
    }

    try {
      // Generate optimized search query using Claude
      const optimizedQuery = await this.generateOptimizedQuery(query);

      // Perform search with optimized query
      const results = this.smartSearch(optimizedQuery, options) as AdvancedSearchResult[];

      // Enhance results with AI insights
      const enhancedResults = await this.enhanceResultsWithAI(results, query);

      return enhancedResults;
    } catch (error) {
      console.error('[EnhancedBimAIAgent] AI search failed:', error);
      // Fallback to regular search
      return this.smartSearch(query, options) as AdvancedSearchResult[];
    }
  }

  /**
   * Generate optimized search query using Claude
   * Similar to ifcproject's generate_cypher_query but for browser-based search
   */
  private async generateOptimizedQuery(userQuery: string): Promise<string> {
    if (!this.claudeConfig) {
      return userQuery;
    }

    const prompt = this.buildQueryOptimizationPrompt(userQuery);

    try {
      const response = await this.callClaude(prompt);
      return response.trim();
    } catch (error) {
      console.error('[EnhancedBimAIAgent] Failed to optimize query:', error);
      return userQuery;
    }
  }

  /**
   * Build prompt for query optimization
   * Inspired by ifcproject's few-shot learning approach
   */
  private buildQueryOptimizationPrompt(userQuery: string): string {
    return `You are an expert in Building Information Modeling (BIM) and IFC (Industry Foundation Classes) data.

Your task is to optimize a user's natural language query into a structured search query for finding BIM elements.

The search system understands:
- Element types (Wall, Door, Window, Beam, Column, Slab, etc.)
- Properties (Level, Category, Material, Manufacturer, etc.)
- Spatial terms (on level X, in room Y, connected to Z)

Examples:

User Query: "Find all steel doors on the second floor"
Optimized Query: type:door material:steel level:2

User Query: "Show me walls made by Cemex"
Optimized Query: type:wall manufacturer:cemex

User Query: "Windows in the living room"
Optimized Query: type:window category:living room

User Query: "Structural beams"
Optimized Query: type:beam category:structural

User Query: "All elements on level 1"
Optimized Query: level:1

Now optimize this query:
User Query: "${userQuery}"
Optimized Query:`;
  }

  /**
   * Enhance search results with AI-generated insights
   */
  private async enhanceResultsWithAI(
    results: AdvancedSearchResult[],
    originalQuery: string
  ): Promise<AdvancedSearchResult[]> {
    if (!this.claudeConfig || results.length === 0) {
      return results;
    }

    try {
      // Generate insights for top 5 results to avoid excessive API calls
      const topResults = results.slice(0, 5);

      const enhancedResults = await Promise.all(
        topResults.map(async (result) => {
          const insights = await this.generateElementInsights(result, originalQuery);
          return {
            ...result,
            aiInsights: insights
          };
        })
      );

      // Return enhanced top results + original remaining results
      return [...enhancedResults, ...results.slice(5)];
    } catch (error) {
      console.error('[EnhancedBimAIAgent] Failed to enhance results:', error);
      return results;
    }
  }

  /**
   * Generate AI insights for a specific element
   */
  private async generateElementInsights(
    result: AdvancedSearchResult,
    query: string
  ): Promise<{ summary?: string; relationships?: string; relevanceExplanation?: string }> {
    if (!this.claudeConfig) {
      return {};
    }

    const element = result.element;
    const relatedElements = this.getRelatedElements(element.uuid);

    const prompt = `Given a BIM element and a user's search query, provide brief insights.

Element:
- Type: ${element.type}
- Name: ${element.name}
- IFC Type: ${element.ifcType || 'N/A'}
- Level: ${element.level || 'N/A'}
- Properties: ${Array.from(element.properties.entries()).slice(0, 5).map(([k, v]) => `${k}: ${v}`).join(', ')}
- Related Elements: ${relatedElements.length} elements

User Query: "${query}"

Provide:
1. A one-sentence summary of this element
2. A brief description of its relationships (if any)
3. Why this element is relevant to the query

Format as JSON:
{
  "summary": "...",
  "relationships": "...",
  "relevanceExplanation": "..."
}`;

    try {
      const response = await this.callClaude(prompt, 0.5); // Lower temperature for structured output
      return JSON.parse(response);
    } catch (error) {
      console.error('[EnhancedBimAIAgent] Failed to generate insights:', error);
      return {};
    }
  }

  /**
   * Call Claude API (Anthropic)
   */
  private async callClaude(prompt: string, temperature = 0.7): Promise<string> {
    if (!this.claudeConfig) {
      throw new Error('Claude AI not configured');
    }

    const endpoint = this.claudeConfig.endpoint || 'https://api.anthropic.com/v1/messages';
    const model = this.claudeConfig.model || 'claude-3-5-sonnet-20241022';
    const maxTokens = this.claudeConfig.maxTokens || 1024;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.claudeConfig.apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: temperature,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Claude API error: ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    return data.content[0].text;
  }

  /**
   * Advanced search with relationship filtering
   */
  searchWithRelationships(
    query: string,
    relationshipFilter?: {
      type: 'aggregates' | 'connectedTo' | 'voids';
      relatedTo?: string; // UUID of related element
    },
    options: SearchOptions = {}
  ): AdvancedSearchResult[] {
    // First, get base search results
    let results = this.smartSearch(query, options) as AdvancedSearchResult[];

    // Apply relationship filter if specified
    if (relationshipFilter) {
      results = results.filter(result => {
        if (!relationshipFilter.relatedTo) {
          return true;
        }

        const related = this.getRelatedElements(result.element.uuid, relationshipFilter.type);
        return related.some(elem => elem.uuid === relationshipFilter.relatedTo);
      });
    }

    return results;
  }

  /**
   * Find elements by spatial proximity
   */
  findNearbyElements(
    position: THREE.Vector3,
    radius: number,
    options: SearchOptions = {}
  ): AdvancedSearchResult[] {
    const results: AdvancedSearchResult[] = [];

    this.elementIndex.forEach((element) => {
      const elementPosition = new THREE.Vector3();
      element.object.getWorldPosition(elementPosition);

      const distance = position.distanceTo(elementPosition);

      if (distance <= radius) {
        results.push({
          element: element as EnhancedBIMElement,
          score: 1 - (distance / radius), // Closer = higher score
          matchedProperties: ['spatial'],
          matchedKeywords: ['proximity']
        });
      }
    });

    // Sort by distance (score)
    results.sort((a, b) => b.score - a.score);

    return results.slice(0, options.maxResults || 100);
  }

  /**
   * Get comprehensive element statistics including relationships
   */
  getEnhancedStatistics() {
    const basicStats = this.getStatistics();

    const relationshipStats = new Map<string, number>();
    this.relationshipIndex.forEach((_, key) => {
      const type = key.split('_')[0];
      relationshipStats.set(type, (relationshipStats.get(type) || 0) + 1);
    });

    return {
      ...basicStats,
      relationships: Object.fromEntries(relationshipStats),
      totalRelationships: this.relationshipIndex.size,
      claudeAIEnabled: !!this.claudeConfig
    };
  }
}
