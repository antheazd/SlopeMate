import { GOOGLE_PLACES_API_KEY } from "@/config/Secret";
import { supabase } from "../utils/supabase/client";

interface PlacesTextSearchResult {
  candidates: {
    place_id: string;
    photos?: {
      photo_reference: string;
      width: number;
      height: number;
    }[];
  }[];
  status: string;
}

interface Resort {
  id: string;
  name: string;
  photoUrl?: string;
}

class ResortImageService {
  private readonly bucketName = 'resort.images';
  private readonly maxWidth = 800; 
  private cache: Map<string, string> = new Map(); 

  async getResortImage(resortId: string, resortName: string): Promise<string | null> {
    try {
      const cacheKey = `${resortId}`;
      if (this.cache.has(cacheKey)) {
        return this.cache.get(cacheKey)!;
      }

      const existingImageUrl = await this.checkExistingImage(resortId);
      if (existingImageUrl) {
        this.cache.set(cacheKey, existingImageUrl);
        return existingImageUrl;
      }

      const imageUrl = await this.fetchAndStoreImageFromPlaces(resortId, resortName);
      
      if (imageUrl) {
        this.cache.set(cacheKey, imageUrl);
        return imageUrl;
      }

      const placeholderUrl = `https://picsum.photos/400/200?random=${resortId}`;
      this.cache.set(cacheKey, placeholderUrl);
      return placeholderUrl;

    } catch (error) {
      console.error(`Error getting image for ${resortName}:`, error);
      return `https://picsum.photos/400/200?random=${resortId}`;
    }
  }

  private async checkExistingImage(resortId: string): Promise<string | null> {
    try {
      const formats = ['jpg', 'jpeg', 'png', 'webp'];
      
      for (const format of formats) {
        const fileName = `${resortId}.${format}`;
        
        const { data, error } = await supabase.storage
          .from(this.bucketName)
          .list('', {
            search: fileName
          });

        if (!error && data && data.length > 0) {
          const { data: { publicUrl } } = supabase.storage
            .from(this.bucketName)
            .getPublicUrl(fileName);
          
          return publicUrl;
        }
      }

      return null;
    } catch (error) {
      console.error('Error checking existing image:', error);
      return null;
    }
  }

  private async fetchAndStoreImageFromPlaces(resortId: string, resortName: string): Promise<string | null> {
    try {
      const placeId = await this.searchPlaceByName(resortName);
      if (!placeId) {
        return null;
      }

      const photoReference = await this.getPhotoReference(placeId);
      if (!photoReference) {
        return null;
      }

      const imageBuffer = await this.downloadPlacePhoto(photoReference);
      if (!imageBuffer) {
        return null;
      }

      const imageUrl = await this.uploadImageToStorage(resortId, imageBuffer);
      if (imageUrl) {
        return imageUrl;
      }

      return null;
    } catch (error) {
      console.error(`Error fetching and storing image for ${resortName}:`, error);
      return null;
    }
  }

  private async searchPlaceByName(resortName: string): Promise<string | null> {
    try {
      const query = `${resortName} ski resort`;
      const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id,photos&key=${GOOGLE_PLACES_API_KEY}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Places API request failed: ${response.status}`);
      }
      
      const data: PlacesTextSearchResult = await response.json();
      
      if (data.status !== 'OK' || !data.candidates || data.candidates.length === 0) {
        console.log(`No places found for query: ${query}`);
        return null;
      }

      return data.candidates[0].place_id;
    } catch (error) {
      console.error('Error searching place:', error);
      return null;
    }
  }

  private async getPhotoReference(placeId: string): Promise<string | null> {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=photos&key=${GOOGLE_PLACES_API_KEY}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Place Details API request failed: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.status !== 'OK' || !data.result?.photos || data.result.photos.length === 0) {
        console.log(`No photos found for place: ${placeId}`);
        return null;
      }

      return data.result.photos[0].photo_reference;
    } catch (error) {
      console.error('Error getting photo reference:', error);
      return null;
    }
  }

  private async downloadPlacePhoto(photoReference: string): Promise<Uint8Array | null> {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${this.maxWidth}&photo_reference=${photoReference}&key=${GOOGLE_PLACES_API_KEY}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Photo download failed: ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      return new Uint8Array(arrayBuffer);
    } catch (error) {
      console.error('Error downloading photo:', error);
      return null;
    }
  }

  private async uploadImageToStorage(resortId: string, imageBuffer: Uint8Array): Promise<string | null> {
    try {
      const fileExtension = this.detectImageFormat(imageBuffer);
      const fileName = `${resortId}.${fileExtension}`;

      const { data, error } = await supabase.storage
        .from(this.bucketName)
        .upload(fileName, imageBuffer, {
          contentType: `image/${fileExtension}`,
          upsert: true, 
        });

      if (error) {
        console.error('Storage upload error:', error);
        return null;
      }

      const { data: { publicUrl } } = supabase.storage
        .from(this.bucketName)
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error) {
      console.error('Error uploading to storage:', error);
      return null;
    }
  }

  private detectImageFormat(buffer: Uint8Array): string {
    // JPEG
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
      return 'jpg';
    }
    // PNG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return 'png';
    }
    // WebP
    if (buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
      return 'webp';
    }
    // Fallback to jpg
    return 'jpg';
  }

 
  async getResortImages(resorts: Resort[]): Promise<Map<string, string>> {
    const results = new Map<string, string>();
    
    const batchSize = 5;
    
    for (let i = 0; i < resorts.length; i += batchSize) {
      const batch = resorts.slice(i, i + batchSize);
      
      const promises = batch.map(async (resort) => {
        const imageUrl = await this.getResortImage(resort.id, resort.name);
        return { id: resort.id, url: imageUrl };
      });

      try {
        const batchResults = await Promise.allSettled(promises);
        
        batchResults.forEach((result, index) => {
          if (result.status === 'fulfilled' && result.value.url) {
            results.set(result.value.id, result.value.url);
          } else {
            // Fallback for unsucessful
            const resort = batch[index];
            results.set(resort.id, `https://picsum.photos/400/200?random=${resort.id}`);
          }
        });

        // Short pause between batches
        if (i + batchSize < resorts.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      } catch (error) {
        console.error('Batch processing error:', error);
        // Fallback for the whole batch
        batch.forEach(resort => {
          results.set(resort.id, `https://picsum.photos/400/200?random=${resort.id}`);
        });
      }
    }

    return results;
  }


  clearCache(): void {
    this.cache.clear();
  }
}

export const resortImageService = new ResortImageService();