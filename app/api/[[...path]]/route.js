import { NextResponse } from 'next/server';
import { MongoClient } from 'mongodb';
import { GoogleGenerativeAI } from '@google/generative-ai';

const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME || 'smartchef';
let cachedClient = null;

async function connectToDatabase() {
  if (cachedClient) {
    return cachedClient;
  }
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  cachedClient = client;
  return client;
}

// Initialize Gemini with Emergent LLM Key
const genAI = new GoogleGenerativeAI(process.env.EMERGENT_LLM_KEY);

// YouTube API endpoint helper
async function fetchYouTubeVideo(videoId) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || apiKey === 'YOUR_YOUTUBE_API_KEY_HERE') {
    return null;
  }
  
  try {
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${videoId}&key=${apiKey}`
    );
    const data = await response.json();
    
    if (data.items && data.items.length > 0) {
      const video = data.items[0];
      return {
        title: video.snippet.title,
        description: video.snippet.description,
        thumbnail: video.snippet.thumbnails.high.url,
        channelTitle: video.snippet.channelTitle
      };
    }
  } catch (error) {
    console.error('YouTube API error:', error);
  }
  return null;
}

// Route handler
export async function GET(request) {
  const { pathname, searchParams } = new URL(request.url);
  const path = pathname.replace('/api/', '');

  try {
    // YouTube Transcript Endpoint
    if (path.startsWith('youtube/transcript')) {
      const videoId = searchParams.get('videoId');
      
      if (!videoId) {
        return NextResponse.json(
          { error: 'Video ID is required' },
          { status: 400 }
        );
      }

      try {
        // Get video details
        let videoData = null;
        try {
          const videoResponse = await youtube.videos.list({
            part: ['snippet', 'contentDetails'],
            id: [videoId]
          });

          if (videoResponse.data.items && videoResponse.data.items.length > 0) {
            const video = videoResponse.data.items[0];
            videoData = {
              title: video.snippet.title,
              description: video.snippet.description,
              thumbnail: video.snippet.thumbnails.high.url,
              channelTitle: video.snippet.channelTitle
            };
          }
        } catch (ytError) {
          console.log('YouTube API not configured, using fallback');
        }

        // Try to get captions (requires OAuth, so we'll use a fallback)
        let transcript = '';
        
        // Fallback: Use video description as transcript for now
        // In production, you would implement proper caption fetching
        if (videoData && videoData.description) {
          transcript = videoData.description;
        }

        if (!transcript) {
          return NextResponse.json(
            { 
              error: 'No transcript available. Please use manual transcript input.',
              videoData 
            },
            { status: 404 }
          );
        }

        return NextResponse.json({
          videoId,
          videoData,
          transcript
        });
      } catch (error) {
        console.error('YouTube API error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch video data. Please use manual transcript or check your YouTube API key.' },
          { status: 500 }
        );
      }
    }

    // Get saved recipes
    if (path === 'recipe/list') {
      const client = await connectToDatabase();
      const db = client.db(DB_NAME);
      const recipes = await db.collection('recipes')
        .find({})
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray();
      
      return NextResponse.json({ recipes });
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const { pathname } = new URL(request.url);
  const path = pathname.replace('/api/', '');

  try {
    const body = await request.json();

    // Parse Recipe with Gemini
    if (path === 'recipe/parse') {
      const { transcript, videoData, dietarySettings } = body;

      if (!transcript) {
        return NextResponse.json(
          { error: 'Transcript is required' },
          { status: 400 }
        );
      }

      try {
        const model = genAI.getGenerativeModel({ 
          model: 'gemini-2.0-flash-exp',
          generationConfig: {
            responseMimeType: 'application/json'
          }
        });

        // Build dietary context
        let dietaryContext = '';
        if (dietarySettings) {
          const allergenList = Object.keys(dietarySettings.allergens)
            .filter(k => dietarySettings.allergens[k])
            .join(', ');
          
          if (allergenList) {
            dietaryContext += `\nALLERGENS TO FLAG: ${allergenList}`;
          }
          
          if (dietarySettings.dietType && dietarySettings.dietType !== 'none') {
            dietaryContext += `\nDIET TYPE: ${dietarySettings.dietType}`;
          }
        }

        const prompt = `Extract a structured recipe from the following cooking video transcript. ${dietaryContext}

Transcript:
${transcript}

Return a JSON object with the following structure:
{
  "title": "Recipe name",
  "description": "Brief description",
  "prepTime": "e.g., 15 min",
  "cookTime": "e.g., 30 min",
  "servings": "e.g., 4 servings",
  "difficulty": "Easy/Medium/Hard",
  "ingredients": ["ingredient with amount"],
  "equipment": ["required equipment"],
  "steps": [
    {
      "instruction": "step description",
      "duration": "optional time"
    }
  ],
  "allergens": ["allergens present in recipe"],
  "dietaryInfo": ["vegan", "gluten-free", etc],
  "tips": ["helpful tips"]
}`;

        const result = await model.generateContent(prompt);
        const response = result.response;
        const recipeText = response.text();
        
        let recipe;
        try {
          recipe = JSON.parse(recipeText);
        } catch (e) {
          // If parsing fails, try to extract JSON from markdown code blocks
          const jsonMatch = recipeText.match(/```json\n([\s\S]*?)\n```/) || 
                           recipeText.match(/```\n([\s\S]*?)\n```/);
          if (jsonMatch) {
            recipe = JSON.parse(jsonMatch[1]);
          } else {
            throw new Error('Failed to parse recipe JSON');
          }
        }

        // Add video data if available
        if (videoData) {
          recipe.sourceVideo = videoData;
        }

        return NextResponse.json({ recipe });
      } catch (error) {
        console.error('Gemini API error:', error);
        return NextResponse.json(
          { error: `Failed to parse recipe: ${error.message}` },
          { status: 500 }
        );
      }
    }

    // Save Recipe
    if (path === 'recipe/save') {
      const { recipe } = body;

      if (!recipe) {
        return NextResponse.json(
          { error: 'Recipe is required' },
          { status: 400 }
        );
      }

      const client = await connectToDatabase();
      const db = client.db(DB_NAME);
      
      const recipeDoc = {
        ...recipe,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await db.collection('recipes').insertOne(recipeDoc);
      
      return NextResponse.json({ 
        success: true,
        recipeId: result.insertedId 
      });
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PUT(request) {
  return NextResponse.json({ error: 'Method not implemented' }, { status: 501 });
}

export async function DELETE(request) {
  return NextResponse.json({ error: 'Method not implemented' }, { status: 501 });
}