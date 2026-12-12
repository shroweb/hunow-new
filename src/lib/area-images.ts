export type AreaImage = {
  src: string;
  alt: string;
  credit?: string;
  source?: string;
};

const commons = (src: string, alt: string, credit: string, source: string): AreaImage => ({
  src,
  alt,
  credit,
  source,
});

export const AREA_IMAGES: Record<string, AreaImage> = {
  "old-town": commons(
    "/img/the-old-town-geograph-org-uk-775277-e366d0-1280.webp",
    "Rooftops and historic buildings in Hull Old Town",
    "Robert Haywood / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:The_Old_Town_-_geograph.org.uk_-_775277.jpg",
  ),
  "fruit-market": commons(
    "/img/humber-street-hull-geograph-org-uk-5102929-9790ac-1280.webp",
    "Humber Street in Hull's Fruit Market",
    "Ian S / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Humber_Street,_Hull_-_geograph.org.uk_-_5102929.jpg",
  ),
  "city-centre": commons(
    "/img/victoria-square-general-overlook-apr23-d712a3-1280.webp",
    "Queen Victoria Square in Hull city centre",
    "Hullian111 / CC BY-SA 4.0",
    "https://commons.wikimedia.org/wiki/File:Victoria_Square_General_Overlook,_Apr23.jpg",
  ),
  avenues: commons(
    "/img/westbourne-avenue-fountain-geograph-org-uk-4747014-1c8d46-1280.webp",
    "The cast-iron fountain on Westbourne Avenue in Hull's Avenues",
    "Jonathan Thacker / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Westbourne_Avenue_fountain_-_geograph.org.uk_-_4747014.jpg",
  ),
  "hessle-road": commons(
    "/img/hessle-road-hull-geograph-org-uk-4513758-c57895-1280.webp",
    "Hessle Road in Hull",
    "Ian S / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Hessle_Road,_Hull_-_geograph.org.uk_-_4513758.jpg",
  ),
  marina: {
    src: "/hull-marina-hero.jpg",
    alt: "Boats moored at Hull Marina",
  },
  "east-hull": commons(
    "/img/east-park-holderness-road-kingston-upon-hull-geogr-8eb71a-1280.webp",
    "East Park on Holderness Road in Hull",
    "Bernard Sharp / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:East_Park,_Holderness_Road,_Kingston_upon_Hull_-_geograph.org.uk_-_7725964.jpg",
  ),
  waterfront: {
    src: "/images/places/the-deep.jpg",
    alt: "The Deep aquarium on Hull's waterfront where the River Hull meets the Humber",
  },
  bransholme: commons(
    "/img/goodhart-road-north-point-shopping-centre-hull-geo-80d6da-1280.webp",
    "North Point Shopping Centre in Bransholme",
    "Ian S / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Goodhart_Road,_North_Point_Shopping_Centre,_Hull_-_geograph.org.uk_-_6866965.jpg",
  ),
  kingswood: commons(
    "/img/kingswood-retail-park-hull-geograph-3296524-6ae0e8-1280.webp",
    "Kingswood Retail Park in Hull",
    "Ian S / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Kingswood_Retail_Park,_Hull_(geograph_3296524).jpg",
  ),
  "beverley-road": commons(
    "/img/beverley-road-kingston-upon-hull-geograph-6540910-ebc030-1280.webp",
    "Beverley Road in Hull",
    "Bernard Sharp / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Beverley_Road,_Kingston_upon_Hull_(geograph_6540910).jpg",
  ),
  "anlaby-road": commons(
    "/img/anlaby-road-kingston-upon-hull-geograph-org-uk-390-49e553-1280.webp",
    "Anlaby Road in Hull",
    "Bernard Sharp / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Anlaby_Road,_Kingston_upon_Hull_-_geograph.org.uk_-_3906383.jpg",
  ),
  "spring-bank": commons(
    "/img/pearson-park-kingston-upon-hull-geograph-org-uk-54-6970bb-1280.webp",
    "Pearson Park beside Hull's Spring Bank area",
    "Bernard Sharp / CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:Pearson_Park,_Kingston_upon_Hull_-_geograph.org.uk_-_5466969.jpg",
  ),
};

export function isGenericAreaImage(src?: string | null) {
  return !src?.trim() || src.includes("images.unsplash.com");
}

export function resolveAreaImage(areaKey: string, configuredImage?: string | null): AreaImage {
  const fallback = AREA_IMAGES[areaKey];
  if (fallback && (isGenericAreaImage(configuredImage) || configuredImage === fallback.src)) {
    return fallback;
  }
  return {
    src: configuredImage?.trim() ?? "",
    alt: `${areaKey.replaceAll("-", " ")} in Hull`,
  };
}
