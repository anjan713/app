'use client';

import { useState } from 'react';
import { ChefHat, Youtube, BookOpen, Settings, Mic, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';

export default function SmartChefApp() {
  const [currentView, setCurrentView] = useState('home');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [manualTranscript, setManualTranscript] = useState('');
  const [recipe, setRecipe] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cookingMode, setCookingMode] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const { toast } = useToast();

  // Settings
  const [dietarySettings, setDietarySettings] = useState({
    allergens: {
      gluten: false,
      dairy: false,
      nuts: false,
      soy: false,
      eggs: false,
      shellfish: false
    },
    dietType: 'none' // vegan, vegetarian, keto, paleo, none
  });

  const extractVideoId = (url) => {
    try {
      if (url.includes('youtube.com/watch')) {
        const urlObj = new URL(url);
        return urlObj.searchParams.get('v');
      } else if (url.includes('youtu.be/')) {
        const parts = url.split('youtu.be/');
        return parts[1]?.split('?')[0];
      } else if (/^[A-Za-z0-9_-]{11}$/.test(url)) {
        return url;
      }
    } catch (e) {
      return null;
    }
    return null;
  };

  const handleExtractRecipe = async (useManual = false) => {
    setLoading(true);
    try {
      let transcript = '';
      let videoData = null;

      if (!useManual) {
        const videoId = extractVideoId(youtubeUrl);
        if (!videoId) {
          toast({
            title: 'Invalid URL',
            description: 'Please enter a valid YouTube URL',
            variant: 'destructive'
          });
          setLoading(false);
          return;
        }

        // Fetch YouTube data and transcript
        const response = await fetch(`/api/youtube/transcript?videoId=${videoId}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch transcript');
        }

        transcript = data.transcript;
        videoData = data.videoData;
      } else {
        transcript = manualTranscript;
      }

      // Parse recipe with Gemini
      const parseResponse = await fetch('/api/recipe/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          videoData,
          dietarySettings
        })
      });

      const recipeData = await parseResponse.json();

      if (!parseResponse.ok) {
        throw new Error(recipeData.error || 'Failed to parse recipe');
      }

      setRecipe(recipeData.recipe);
      setCurrentView('recipe');

      toast({
        title: 'Success!',
        description: 'Recipe extracted successfully'
      });
    } catch (error) {
      console.error('Error:', error);
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const speakText = (text) => {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    utterance.pitch = 1;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const startCooking = () => {
    setCookingMode(true);
    setCurrentStep(0);
    setCurrentView('cook');
    if (recipe?.steps?.[0]) {
      speakText(`Let's start cooking. Step 1: ${recipe.steps[0].instruction}`);
    }
  };

  const nextStep = () => {
    if (currentStep < recipe.steps.length - 1) {
      const newStep = currentStep + 1;
      setCurrentStep(newStep);
      speakText(`Step ${newStep + 1}: ${recipe.steps[newStep].instruction}`);
    } else {
      speakText('Congratulations! You have completed the recipe.');
    }
  };

  const previousStep = () => {
    if (currentStep > 0) {
      const newStep = currentStep - 1;
      setCurrentStep(newStep);
      speakText(`Step ${newStep + 1}: ${recipe.steps[newStep].instruction}`);
    }
  };

  const repeatStep = () => {
    if (recipe?.steps?.[currentStep]) {
      speakText(`Step ${currentStep + 1}: ${recipe.steps[currentStep].instruction}`);
    }
  };

  const saveRecipe = async () => {
    try {
      const response = await fetch('/api/recipe/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipe })
      });

      if (response.ok) {
        toast({
          title: 'Saved!',
          description: 'Recipe saved to your collection'
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to save recipe',
        variant: 'destructive'
      });
    }
  };

  // Home View
  const HomeView = () => (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="flex justify-center">
          <div className="bg-primary/10 p-6 rounded-full">
            <ChefHat className="h-16 w-16 text-primary" />
          </div>
        </div>
        <h1 className="text-4xl font-bold tracking-tight">SmartChef</h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          Turn YouTube cooking videos into structured, dietary-aware, voice-guided recipes
        </p>
      </div>

      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Extract Recipe</CardTitle>
          <CardDescription>
            Paste a YouTube cooking video URL or enter a transcript manually
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="youtube" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="youtube">
                <Youtube className="h-4 w-4 mr-2" />
                YouTube URL
              </TabsTrigger>
              <TabsTrigger value="manual">
                <BookOpen className="h-4 w-4 mr-2" />
                Manual Transcript
              </TabsTrigger>
            </TabsList>
            <TabsContent value="youtube" className="space-y-4">
              <div className="space-y-2">
                <Input
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                />
              </div>
              <Button
                onClick={() => handleExtractRecipe(false)}
                disabled={!youtubeUrl || loading}
                className="w-full"
              >
                {loading ? 'Extracting...' : 'Extract Recipe'}
              </Button>
            </TabsContent>
            <TabsContent value="manual" className="space-y-4">
              <Textarea
                placeholder="Paste the video transcript here..."
                value={manualTranscript}
                onChange={(e) => setManualTranscript(e.target.value)}
                rows={10}
              />
              <Button
                onClick={() => handleExtractRecipe(true)}
                disabled={!manualTranscript || loading}
                className="w-full"
              >
                {loading ? 'Processing...' : 'Parse Recipe'}
              </Button>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
        <Card>
          <CardHeader>
            <Youtube className="h-8 w-8 text-primary mb-2" />
            <CardTitle className="text-lg">Video Processing</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Extract recipes from YouTube cooking videos automatically
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <BookOpen className="h-8 w-8 text-primary mb-2" />
            <CardTitle className="text-lg">Dietary Aware</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Filter recipes based on allergens and dietary preferences
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Mic className="h-8 w-8 text-primary mb-2" />
            <CardTitle className="text-lg">Voice Guided</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Hands-free cooking with voice instructions and controls
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );

  // Recipe View
  const RecipeView = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => setCurrentView('home')}>
          ← Back
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={saveRecipe}>
            Save Recipe
          </Button>
          <Button onClick={startCooking}>
            <Mic className="h-4 w-4 mr-2" />
            Start Cooking
          </Button>
        </div>
      </div>

      {recipe && (
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold mb-2">{recipe.title}</h1>
            <p className="text-muted-foreground">{recipe.description}</p>
            <div className="flex gap-2 mt-4 flex-wrap">
              <Badge variant="secondary">
                <svg className="h-3 w-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {recipe.prepTime} prep
              </Badge>
              <Badge variant="secondary">
                <svg className="h-3 w-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                </svg>
                {recipe.cookTime} cook
              </Badge>
              <Badge variant="secondary">
                <svg className="h-3 w-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                {recipe.servings} servings
              </Badge>
              {recipe.difficulty && (
                <Badge variant="outline">{recipe.difficulty}</Badge>
              )}
            </div>
          </div>

          {recipe.dietaryInfo && recipe.dietaryInfo.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Dietary Information</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2 flex-wrap">
                  {recipe.dietaryInfo.map((info, idx) => (
                    <Badge key={idx} variant="secondary">
                      {info}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {recipe.allergens && recipe.allergens.length > 0 && (
            <Card className="border-orange-200">
              <CardHeader>
                <CardTitle className="text-lg text-orange-600">⚠️ Allergen Warning</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2 flex-wrap">
                  {recipe.allergens.map((allergen, idx) => (
                    <Badge key={idx} variant="destructive">
                      {allergen}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Ingredients</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {recipe.ingredients.map((ingredient, idx) => (
                    <li key={idx} className="flex items-start">
                      <span className="mr-2">•</span>
                      <span>{ingredient}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {recipe.equipment && recipe.equipment.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Equipment</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {recipe.equipment.map((item, idx) => (
                      <li key={idx} className="flex items-start">
                        <span className="mr-2">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Instructions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recipe.steps.map((step, idx) => (
                  <div key={idx} className="flex gap-4">
                    <div className="flex-shrink-0">
                      <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold">
                        {idx + 1}
                      </div>
                    </div>
                    <div className="flex-1 pt-1">
                      <p>{step.instruction}</p>
                      {step.duration && (
                        <p className="text-sm text-muted-foreground mt-1">
                          ⏱️ {step.duration}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {recipe.tips && recipe.tips.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Tips & Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {recipe.tips.map((tip, idx) => (
                    <li key={idx} className="flex items-start">
                      <span className="mr-2">💡</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );

  // Cook View (Voice-Guided)
  const CookView = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => {
          stopSpeaking();
          setCookingMode(false);
          setCurrentView('recipe');
        }}>
          ← Back to Recipe
        </Button>
        <div className="flex items-center gap-2">
          <Switch
            checked={voiceEnabled}
            onCheckedChange={setVoiceEnabled}
          />
          <Label>Voice Enabled</Label>
        </div>
      </div>

      {recipe && (
        <div className="space-y-6">
          <div className="text-center">
            <h1 className="text-3xl font-bold mb-2">{recipe.title}</h1>
            <Progress value={((currentStep + 1) / recipe.steps.length) * 100} className="max-w-md mx-auto" />
            <p className="text-muted-foreground mt-2">
              Step {currentStep + 1} of {recipe.steps.length}
            </p>
          </div>

          <Card className="max-w-3xl mx-auto">
            <CardHeader>
              <CardTitle className="text-2xl">Current Step</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="bg-primary/5 p-6 rounded-lg">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary text-primary-foreground font-bold text-xl">
                      {currentStep + 1}
                    </div>
                  </div>
                  <div className="flex-1 pt-2">
                    <p className="text-xl">{recipe.steps[currentStep].instruction}</p>
                    {recipe.steps[currentStep].duration && (
                      <p className="text-lg text-muted-foreground mt-3">
                        ⏱️ {recipe.steps[currentStep].duration}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 justify-center flex-wrap">
                <Button
                  variant="outline"
                  onClick={previousStep}
                  disabled={currentStep === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={repeatStep}
                  disabled={!voiceEnabled}
                >
                  <Volume2 className="h-4 w-4 mr-2" />
                  {isSpeaking ? 'Speaking...' : 'Repeat'}
                </Button>
                {isSpeaking && (
                  <Button variant="outline" onClick={stopSpeaking}>
                    Stop
                  </Button>
                )}
                <Button
                  onClick={nextStep}
                  disabled={currentStep === recipe.steps.length - 1}
                >
                  {currentStep === recipe.steps.length - 1 ? 'Finish' : 'Next'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="max-w-3xl mx-auto">
            <CardHeader>
              <CardTitle>All Steps</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-64">
                <div className="space-y-3">
                  {recipe.steps.map((step, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg cursor-pointer transition-colors ${
                        idx === currentStep
                          ? 'bg-primary/10 border-2 border-primary'
                          : idx < currentStep
                          ? 'bg-muted/50 opacity-50'
                          : 'bg-muted/20'
                      }`}
                      onClick={() => {
                        setCurrentStep(idx);
                        speakText(`Step ${idx + 1}: ${step.instruction}`);
                      }}
                    >
                      <div className="flex gap-3">
                        <span className="font-bold">{idx + 1}.</span>
                        <span>{step.instruction}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );

  // Settings View
  const SettingsView = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Settings</h1>
        <Button variant="outline" onClick={() => setCurrentView('home')}>
          ← Back
        </Button>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Dietary Restrictions</CardTitle>
          <CardDescription>
            Set your allergens and dietary preferences to filter recipes
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="font-semibold mb-3">Allergens to Avoid</h3>
            <div className="space-y-3">
              {Object.keys(dietarySettings.allergens).map((allergen) => (
                <div key={allergen} className="flex items-center space-x-2">
                  <Checkbox
                    id={allergen}
                    checked={dietarySettings.allergens[allergen]}
                    onCheckedChange={(checked) => {
                      setDietarySettings(prev => ({
                        ...prev,
                        allergens: {
                          ...prev.allergens,
                          [allergen]: checked
                        }
                      }));
                    }}
                  />
                  <Label htmlFor={allergen} className="capitalize cursor-pointer">
                    {allergen}
                  </Label>
                </div>
              ))}
            </div>
          </div>

          <Separator />

          <div>
            <h3 className="font-semibold mb-3">Diet Type</h3>
            <div className="space-y-3">
              {['none', 'vegan', 'vegetarian', 'keto', 'paleo'].map((diet) => (
                <div key={diet} className="flex items-center space-x-2">
                  <Checkbox
                    id={diet}
                    checked={dietarySettings.dietType === diet}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setDietarySettings(prev => ({ ...prev, dietType: diet }));
                      }
                    }}
                  />
                  <Label htmlFor={diet} className="capitalize cursor-pointer">
                    {diet === 'none' ? 'No Preference' : diet}
                  </Label>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Voice Settings</CardTitle>
          <CardDescription>
            Configure voice guidance for cooking mode
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Enable Voice Guidance</Label>
              <p className="text-sm text-muted-foreground">
                Read instructions aloud during cooking
              </p>
            </div>
            <Switch
              checked={voiceEnabled}
              onCheckedChange={setVoiceEnabled}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setCurrentView('home')}>
              <ChefHat className="h-6 w-6 text-primary" />
              <span className="font-bold text-xl">SmartChef</span>
            </div>
            <nav className="flex gap-2">
              <Button
                variant={currentView === 'home' ? 'default' : 'ghost'}
                onClick={() => setCurrentView('home')}
              >
                Home
              </Button>
              <Button
                variant={currentView === 'settings' ? 'default' : 'ghost'}
                onClick={() => setCurrentView('settings')}
              >
                <Settings className="h-4 w-4 mr-2" />
                Settings
              </Button>
            </nav>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {currentView === 'home' && <HomeView />}
        {currentView === 'recipe' && <RecipeView />}
        {currentView === 'cook' && <CookView />}
        {currentView === 'settings' && <SettingsView />}
      </main>

      <Toaster />
    </div>
  );
}