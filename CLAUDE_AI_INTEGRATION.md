# Claude AI Integration for BIM Search

## Overview

This implementation integrates **Anthropic's Claude AI** with the BIM viewer's search capabilities, combining:
- **ifcproject's approach**: OpenAI-powered natural language to query conversion
- **bim-viewer's strengths**: Browser-based 3D visualization with real-time interaction
- **Enhanced with Claude**: Anthropic's latest Claude 3.5 Sonnet for superior BIM understanding

## 🎯 Why Claude AI?

Claude 3.5 Sonnet offers several advantages for BIM search:
1. **Superior Context Understanding**: Better at understanding complex architectural/construction terminology
2. **Structured Output**: Excellent at generating JSON and structured responses
3. **Few-Shot Learning**: Learns patterns quickly from examples (inspired by ifcproject)
4. **Safety & Accuracy**: More accurate with fewer hallucinations

## 🚀 Features

### Three Search Modes

#### 1. **AI Mode** (Claude-Powered) 🤖
- **Query Optimization**: Claude analyzes your natural language query and optimizes it
- **AI Insights**: Top 5 results include:
  - Element summary
  - Relationship descriptions
  - Relevance explanations
- **Best For**: Complex queries, first-time users, exploratory searches

#### 2. **Smart Mode** (Semantic NLP)
- Semantic query parsing
- Type/level extraction
- Fuzzy matching
- **Best For**: Quick searches, power users

#### 3. **Basic Mode** (Keyword)
- Simple keyword matching
- Fast performance
- **Best For**: Exact searches, known element names

### Relationship-Aware Search

Inspired by ifcproject's Neo4j graph approach, the enhanced agent tracks:
- **Aggregates**: Parent-child containment hierarchies
- **Connections**: Element-to-element relationships
- **Spatial Proximity**: Nearby elements

### Enhanced IFC Property Extraction

Combines approaches from both projects:
- **From ifcproject**: PropertySets, Materials, GlobalId
- **From bim-viewer**: GLTF extensions, Element ID, Level, Category

## 📖 Setup Guide

### Step 1: Get Claude API Key

1. Go to [Anthropic Console](https://console.anthropic.com/)
2. Sign up or log in
3. Navigate to API Keys
4. Create a new API key (starts with `sk-ant-...`)

### Step 2: Configure in BIM Viewer

1. Open the BIM viewer
2. Click the search icon in the bottom bar
3. Click **"Setup Claude"** button
4. Enter your API key
5. Click **"Save & Enable"**

Your API key is stored **locally** in your browser's localStorage and never sent to any server except Anthropic's API.

### Step 3: Start Searching!

Try queries like:
- `"all walls on level 2"`
- `"find steel doors"`
- `"windows in living room"`
- `"structural beams with high GWP"`

## 🔧 Technical Architecture

### EnhancedBimAIAgent Class

```typescript
class EnhancedBimAIAgent extends BimAIAgent {
  private claudeConfig?: ClaudeConfig;
  private relationshipIndex: Map<string, Set<string>>;

  // AI-powered search
  async aiSearch(query: string, options: SearchOptions): Promise<AdvancedSearchResult[]>

  // Relationship queries
  getRelatedElements(uuid: string, type?: string): BIMElement[]

  // Spatial queries
  findNearbyElements(position: Vector3, radius: number): AdvancedSearchResult[]
}
```

### Claude API Integration

```typescript
interface ClaudeConfig {
  apiKey: string;
  model?: string; // Default: 'claude-3-5-sonnet-20241022'
  temperature?: number; // Default: 0.7
  maxTokens?: number; // Default: 1024
}
```

### Few-Shot Learning Prompts

The system uses few-shot learning (inspired by ifcproject's approach) to teach Claude about BIM queries:

```
Example:
User Query: "Find all steel doors on the second floor"
Optimized Query: type:door material:steel level:2
```

Claude learns from these examples to optimize user queries.

### AI-Generated Insights

For top 5 search results, Claude provides:

```json
{
  "summary": "A steel entrance door located on the ground floor",
  "relationships": "Connected to Wall #123, part of Entrance assembly",
  "relevanceExplanation": "Matches your search for steel doors and is on the requested floor"
}
```

## 🔒 Security & Privacy

### API Key Storage
- Stored in browser's `localStorage`
- Never sent to any server except Anthropic
- Can be cleared anytime

### CORS Considerations
The Claude API calls are made directly from the browser using `fetch()`. Ensure your application is served over HTTPS in production.

### Rate Limiting
To avoid excessive API calls:
- Only top 5 results get AI insights
- Debounced search (300ms delay)
- Fallback to Smart mode if API fails

## 💡 Usage Examples

### Basic Search
```typescript
// User types: "doors"
// AI Mode: Claude optimizes to "type:door"
// Returns all doors with AI summaries for top 5
```

### Complex Search
```typescript
// User types: "find all load-bearing walls on the second floor made by Cemex"
// AI Mode: Claude understands and optimizes to "type:wall category:structural level:2 manufacturer:cemex"
// Returns exact matches with relevance explanations
```

### Relationship Search
```typescript
// User types: "what's connected to this beam?"
// AI Mode: Finds element relationships and provides context
```

## 📊 Performance Comparison

| Mode | Speed | Accuracy | Cost |
|------|-------|----------|------|
| AI (Claude) | ~2-3s | Highest | $0.001-0.003/query |
| Smart | <100ms | High | Free |
| Basic | <10ms | Medium | Free |

## 🔄 Integration with ifcproject

This implementation brings ifcproject's key concepts to the browser:

### From ifcproject
- ✅ AI-powered query generation
- ✅ Few-shot learning approach
- ✅ Relationship tracking (aggregates, connections)
- ✅ Comprehensive IFC property extraction
- ✅ Natural language understanding

### New in bim-viewer
- ✅ Browser-based (no Python backend needed)
- ✅ Real-time 3D visualization
- ✅ Claude AI (vs OpenAI)
- ✅ Client-side processing (privacy)
- ✅ Incremental indexing for large models

## 🎓 For BIMcollab Interview

This integration demonstrates:

### 1. **AI/ML Integration** ⭐
- Practical use of LLMs for domain-specific tasks
- Few-shot learning implementation
- Prompt engineering for BIM queries

### 2. **Full-Stack Architecture** ⭐
- Frontend AI integration
- API integration best practices
- State management with complex async operations

### 3. **BIM Expertise** ⭐
- Understanding of IFC data structures
- Property set handling
- Relationship modeling (inspired by Neo4j approach)

### 4. **Performance Engineering** ⭐
- Optimized for 100k+ elements
- Smart caching strategies
- Fallback mechanisms

### 5. **User Experience** ⭐
- Progressive enhancement (works without Claude)
- Clear visual feedback
- Intuitive setup process

## 🐛 Troubleshooting

### "Claude API error: 401"
- Check your API key is valid
- Ensure key starts with `sk-ant-`
- Verify account has credits

### "Search failed: NetworkError"
- Check internet connection
- Verify HTTPS if in production
- Check CORS settings

### "AI insights not showing"
- Ensure you're in AI mode (not Smart/Basic)
- Check console for API errors
- Try re-indexing the model

## 🔮 Future Enhancements

1. **Backend Integration**: Optional Python backend for Neo4j graph queries
2. **Caching**: Cache AI query optimizations
3. **Learning**: Learn from user click patterns
4. **Spatial Queries**: "find all elements within 5m of this wall"
5. **Aggregations**: "total volume of all concrete walls"

## 📚 References

- [ifcproject Repository](https://github.com/yuyut/ifcproject)
- [Anthropic Claude API](https://docs.anthropic.com/)
- [IFC Specification](https://technical.buildingsmart.org/standards/ifc/)

---

**Created for BIMcollab Software Engineer Position**
*Demonstrating advanced AI integration, BIM expertise, and full-stack development capabilities*
