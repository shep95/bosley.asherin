/**
 * News livestreams, straight from the source: each broadcaster's own stream
 * (HLS, the format their own sites play), with no platform in between.
 * Nothing here is assumed to be on air. The server asks each stream's
 * address for its playlist and lists a channel only when the broadcaster
 * answers and allows other sites to play it (see server/feed-sources.ts,
 * `streams`). A channel that is off air, moved, or closed to embedding
 * simply doesn't appear. Several addresses can be given; the first that
 * answers is used.
 */
export type Scope = "global" | "national" | "local";

export interface Channel {
  id: string;
  name: string;
  iso2: string;
  scope: Scope;
  /** the broadcaster's own stream address(es) */
  urls: string[];
  /** the broadcaster's own site, for when a stream cannot play in the page */
  site: string;
  place?: string;
  lang?: string;
}

const c = (id: string, name: string, iso2: string, scope: Scope, site: string, urls: string | string[], lang?: string, place?: string): Channel => ({
  id,
  name,
  iso2,
  scope,
  site,
  urls: Array.isArray(urls) ? urls : [urls],
  ...(lang ? { lang } : {}),
  ...(place ? { place } : {}),
});

const F24 = (code: string, id: string) => [`https://live.france24.com/hls/live/${id}/F24_${code}_HI_HLS/master_5000.m3u8`, `https://static.france24.com/live/F24_${code}_LO_HLS/live_web.m3u8`];
const CBS = (city: string, hash: string) => `https://cbsn-${city}.cbsnstream.cbsnews.com/out/v1/${hash}/master.m3u8`;

export const CHANNELS: Channel[] = [
  // ---- broadcast to the whole world
  c("aje", "Al Jazeera English", "QA", "global", "https://www.aljazeera.com/live", "https://live-hls-web-aje.getaj.net/AJE/index.m3u8"),
  c("aja", "Al Jazeera Arabic", "QA", "global", "https://www.aljazeera.net/live", "https://live-hls-web-aja.getaj.net/AJA/index.m3u8", "ar"),
  c("ajm", "Al Jazeera Mubasher", "QA", "global", "https://www.aljazeeramubasher.net/live", "https://live-hls-web-ajm.getaj.net/AJM/index.m3u8", "ar"),
  c("f24en", "France 24 English", "FR", "global", "https://www.france24.com/en/live", F24("EN", "2037218-b")),
  c("f24fr", "France 24 Français", "FR", "global", "https://www.france24.com/fr/direct", F24("FR", "2037179-b"), "fr"),
  c("f24ar", "France 24 Arabic", "FR", "global", "https://www.france24.com/ar/live", F24("AR", "2037222-b"), "ar"),
  c("f24es", "France 24 Español", "FR", "global", "https://www.france24.com/es/en-vivo", F24("ES", "2037220-b"), "es"),
  c("dwen", "DW English", "DE", "global", "https://www.dw.com/en/live-tv/channel-english", "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8"),
  c("dwar", "DW عربية", "DE", "global", "https://www.dw.com/ar/live-tv/channel-arabic", "https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8", "ar"),
  c("dwes", "DW Español", "DE", "global", "https://www.dw.com/es/live-tv/channel-spanish", "https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/index.m3u8", "es"),
  c("dwde", "DW Deutsch", "DE", "global", "https://www.dw.com/de/live-tv/channel-german", "https://dwamdstream106.akamaized.net/hls/live/2017965/dwstream106/index.m3u8", "de"),
  c("nhk", "NHK World-Japan", "JP", "global", "https://www3.nhk.or.jp/nhkworld/en/live/", ["https://masterpl.hls.nhkworld.jp/hls/w/live/master.m3u8", "https://nhkwlive-ojp.akamaized.net/hls/live/2003459/nhkwlive-ojp-en/index.m3u8"]),
  c("cgtn", "CGTN", "CN", "global", "https://www.cgtn.com/tv", ["https://news.cgtn.com/resource/live/english/cgtn-news.m3u8", "https://english-livebkali.cgtn.com/live/encgtn.m3u8"]),
  c("cgtnes", "CGTN Español", "CN", "global", "https://espanol.cgtn.com/", "https://news.cgtn.com/resource/live/espanol/cgtn-e.m3u8", "es"),
  c("cgtnfr", "CGTN Français", "CN", "global", "https://francais.cgtn.com/", "https://news.cgtn.com/resource/live/french/cgtn-f.m3u8", "fr"),
  c("cgtnar", "CGTN Arabic", "CN", "global", "https://arabic.cgtn.com/", "https://news.cgtn.com/resource/live/arabic/cgtn-a.m3u8", "ar"),
  c("trtworld", "TRT World", "TR", "global", "https://www.trtworld.com/live", "https://tv-trtworld.medya.trt.com.tr/master.m3u8"),
  c("trtarabi", "TRT Arabi", "TR", "global", "https://www.trtarabi.com/live", "https://tv-trtarabi.medya.trt.com.tr/master.m3u8", "ar"),
  c("bloomberg", "Bloomberg Television", "US", "global", "https://www.bloomberg.com/live", ["https://www.bloomberg.com/media-manifest/streams/us.m3u8", "https://www.bloomberg.com/media-manifest/streams/phoenix-us.m3u8"]),
  c("bloombergeu", "Bloomberg Europe", "GB", "global", "https://www.bloomberg.com/live/europe", "https://www.bloomberg.com/media-manifest/streams/eu.m3u8"),
  c("bloombergasia", "Bloomberg Asia", "HK", "global", "https://www.bloomberg.com/live/asia", "https://www.bloomberg.com/media-manifest/streams/asia.m3u8"),
  c("cna", "CNA", "SG", "global", "https://www.channelnewsasia.com/watch", "https://d2e1asnsl7br7b.cloudfront.net/7782e205e72f43aeb4a48ec97f66ebbe/index.m3u8"),
  c("arirang", "Arirang", "KR", "global", "https://www.arirang.com/", "https://amdlive-ch01-ctnd-com.akamaized.net/arirang_1ch/smil:arirang_1ch.smil/playlist.m3u8"),
  c("kbsworld", "KBS World", "KR", "global", "https://world.kbs.co.kr/", "https://kbsworld-ott.akamaized.net/hls/live/2002341/kbsworld/master.m3u8"),
  c("taiwanplus", "TaiwanPlus", "TW", "global", "https://www.taiwanplus.com/live", "https://bcovlive-a.akamaihd.net/rce33d845cb9e42dfa302c7ac345f7858/ap-northeast-1/6282251407001/playlist.m3u8"),
  c("abcau", "ABC News Australia", "AU", "global", "https://www.abc.net.au/news/newschannel", "https://abc-iview-mediapackagestreams-2.akamaized.net/out/v1/6e1cc6d25ec0480ea099a5399d73bc4b/index.m3u8"),
  c("wion", "WION", "IN", "global", "https://www.wionews.com/live-tv", "https://d7x8z4yuq42qn.cloudfront.net/index_7.m3u8"),
  c("i24en", "i24NEWS English", "IL", "global", "https://www.i24news.tv/en/tv/live", "https://bcovlive-a.akamaihd.net/ecf224f43f3b43e69471a7b626481af0/eu-central-1/5377161796001/playlist.m3u8"),
  c("presstv", "Press TV", "IR", "global", "https://www.presstv.ir/live", ["https://cdnlive.presstv.ir/cdnlive/smil:cdnlive.smil/playlist.m3u8", "https://live.presstv.ir/hls/presstv.m3u8"]),
  c("rt", "RT News", "RU", "global", "https://www.rt.com/on-air/", "https://rt-glb.rttv.com/dvr/rtnews/playlist.m3u8"),
  c("telesur", "teleSUR", "VE", "global", "https://www.telesurtv.net/en-vivo/", "https://mblesmain01.telesur.ultrabase.net/mbliveMain/hd/playlist.m3u8", "es"),
  c("africa24", "Africa 24", "CM", "global", "https://africa24tv.com/", "https://africa24.vedge.infomaniak.com/livecast/ik:africa24/manifest.m3u8", "fr"),
  c("africa24en", "Africa 24 English", "CM", "global", "https://africa24tv.com/", "https://edge12.vedge.infomaniak.com/livecast/ik:africa24english/manifest.m3u8"),
  c("currenttime", "Current Time (RFE/RL)", "CZ", "global", "https://www.currenttime.tv/live", "https://rferl-ingest.akamaized.net/hls/live/2121738/tvmc05/playlist.m3u8", "ru"),

  // ---- national newsrooms
  c("cbs", "CBS News 24/7", "US", "national", "https://www.cbsnews.com/live/", CBS("us", "55a8648e8f134e82a470f83d562deeca")),
  c("abcus", "ABC News Live", "US", "national", "https://abcnews.go.com/Live", "https://content.uplynk.com/channel/3324f2467c414329b3b0cc5cd987b6be.m3u8"),
  c("scripps", "Scripps News", "US", "national", "https://www.scrippsnews.com/watch", "https://content.uplynk.com/channel/4bb4901b934c4e029fd4c1abfc766c37.m3u8"),
  c("newsmax", "Newsmax", "US", "national", "https://www.newsmaxtv.com/", "https://nmxlive.akamaized.net/hls/live/529965/Live_1/index.m3u8"),
  c("yahoofinance", "Yahoo Finance", "US", "national", "https://finance.yahoo.com/live/", "https://d1ewctnvcwvvvu.cloudfront.net/playlist.m3u8"),
  c("cheddar", "Cheddar News", "US", "national", "https://www.cheddar.com/live", "https://livestream.chdrstatic.com/b93e5b0d43ea306310a379971e384964acbe4990ce193c0bd50078275a9a657d/cheddar-42620/cheddarweblive/cheddar/primary/2.m3u8"),
  c("gbnews", "GB News", "GB", "national", "https://www.gbnews.com/watch/live", "https://live-gbnews.simplestreamcdn.com/live5/gbnews/bitrate1.isml/manifest.m3u8"),
  c("globalnews", "Global News", "CA", "national", "https://globalnews.ca/live/national/", "https://live.corusdigitaldev.com/groupd/live/49a91e7f-1023-430f-8d66-561055f3d0f7/live.isml/.m3u8"),
  c("cbc", "CBC News Network", "CA", "national", "https://www.cbc.ca/player/news/live", "https://cbcnewshd-f.akamaihd.net/i/cbcnews_1@8981/index_2500_av-p.m3u8"),
  c("tagesschau", "tagesschau24", "DE", "national", "https://www.tagesschau.de/multimedia/livestreams", "https://tagesschau.akamaized.net/hls/live/2020115/tagesschau/tagesschau_1/master.m3u8", "de"),
  c("welt", "WELT", "DE", "national", "https://www.welt.de/tv-programm-live-stream/", "https://w-live2weltcms.akamaized.net/hls/live/2041019/Welt-LivePGM/index.m3u8", "de"),
  c("phoenix", "phoenix", "DE", "national", "https://www.phoenix.de/livestream.html", "https://zdf-hls-19.akamaized.net/hls/live/2016502/de/high/master.m3u8", "de"),
  c("bfmtv", "BFMTV", "FR", "national", "https://www.bfmtv.com/en-direct/", "https://ncdn-live-bfm.pfd.sfr.net/shls/LIVE$BFM_TV/index.m3u8?end=END&start=LIVE", "fr"),
  c("rtve24", "RTVE Canal 24 Horas", "ES", "national", "https://www.rtve.es/play/videos/directo/canales-lineales/24h/", ["https://rtvelivestream.akamaized.net/rtvesec/24h/24h_main_dvr.m3u8", "https://ztnr.rtve.es/ztnr/1694255.m3u8"], "es"),
  c("rainews", "RaiNews24", "IT", "national", "https://www.rainews.it/notiziari/rainews24", "https://rainews1-live.akamaized.net/hls/live/598326/rainews1/rainews1/playlist.m3u8", "it"),
  c("sicnoticias", "SIC Notícias", "PT", "national", "https://sicnoticias.pt/direto", "https://d1zx6l1dn8vaj5.cloudfront.net/out/v1/b89cc37caa6d418eb423cf092a2ef970/index.m3u8", "pt"),
  c("rtp3", "RTP Notícias", "PT", "national", "https://www.rtp.pt/play/direto/rtp3", "https://streaming-live.rtp.pt/liverepeater/smil:rtpn.smil/playlist.m3u8", "pt"),
  c("ertnews", "ERT News", "GR", "national", "https://www.ertflix.gr/", "https://ertflix.akamaized.net/ertlive/ertnews/default/index.m3u8", "el"),
  c("skai", "SKAI", "GR", "national", "https://www.skaitv.gr/live", "https://skai-live.siliconweb.com/media/cambria4/index.m3u8", "el"),
  c("trthaber", "TRT Haber", "TR", "national", "https://www.trthaber.com/canli-yayin-izle.html", "https://tv-trthaber.medya.trt.com.tr/master.m3u8", "tr"),
  c("cnnturk", "CNN Türk", "TR", "national", "https://www.cnnturk.com/canli-yayin", "https://live.duhnet.tv/S2/HLS_LIVE/cnnturknp/playlist.m3u8", "tr"),
  c("ntvtr", "NTV", "TR", "national", "https://www.ntv.com.tr/canli-yayin/ntv", "https://dogus-live.daioncdn.net/ntv/ntv.m3u8", "tr"),
  c("freedomua", "FREEDOM", "UA", "national", "https://uatv.ua/", "https://freedom.cdn-01.cosmonova.net.ua/mobile-app/main/freedom/master.m3u8"),
  c("24kanal", "24 Kanal", "UA", "national", "https://24tv.ua/onlajn_tv", "https://streamvideol1.luxnet.ua/news24/smil:news24.stream.smil/playlist.m3u8", "uk"),
  c("1tvge", "First Channel", "GE", "national", "https://1tv.ge/live/", "https://tv.cdn.xsg.ge/gpb-1tv/index.m3u8", "ka"),
  c("khabar24", "Khabar 24", "KZ", "national", "https://24.kz/ru/live", "https://live-24kz.cdnvideo.ru/24kz/24kz.sdp/playlist.m3u8", "kk"),
  c("kan11", "Kan 11", "IL", "national", "https://www.kan.org.il/live/", "https://kan11.media.kan.org.il/hls/live/2024514/2024514/master.m3u8", "he"),
  c("alarabiya", "Al Arabiya", "AE", "national", "https://www.alarabiya.net/live-stream", "https://live.alarabiya.net/alarabiapublish/alarabiya.smil/playlist.m3u8", "ar"),
  c("alhadath", "Al Hadath", "SA", "national", "https://www.alhadath.net/live-stream", "https://av.alarabiya.net/alarabiapublish/alhadath.smil/playlist.m3u8", "ar"),
  c("skyarabia", "Sky News Arabia", "AE", "national", "https://www.skynewsarabia.com/livestream", "https://stream.skynewsarabia.com/hls/sna.m3u8", "ar"),
  c("ekhbariya", "Al Ekhbariya", "SA", "national", "https://www.sba.sa/", "https://shd-gcp-live.edgenextcdn.net/live/bitmovin-al-ekhbaria/297b3ef1cd0633ad9cfba7473a686a06/index.m3u8", "ar"),
  c("almayadeen", "Al Mayadeen", "LB", "national", "https://www.almayadeen.net/live", "https://mdnlv.cdn.octivid.com/almdn/smil:mpegts.stream.smil/playlist.m3u8", "ar"),
  c("rudaw", "Rudaw", "IQ", "national", "https://www.rudaw.net/english/onair/tv/live", "https://svs.itworkscdn.net/rudawlive/rudawlive.smil/playlist.m3u8", "ku"),
  c("k24", "Kurdistan24", "IQ", "national", "https://www.kurdistan24.net/en/live", "https://d1x82nydcxndze.cloudfront.net/live/index.m3u8", "ku"),
  c("ndtv", "NDTV 24x7", "IN", "national", "https://www.ndtv.com/video/live/channel/ndtv24x7", "https://ndtv24x7elemarchana.akamaized.net/hls/live/2003678/ndtv24x7/master.m3u8"),
  c("ndtvindia", "NDTV India", "IN", "national", "https://ndtv.in/livetv-ndtvindia", "https://ndtvindiaelemarchana.akamaized.net/hls/live/2003679/ndtvindia/master.m3u8", "hi"),
  c("indiatoday", "India Today", "IN", "national", "https://www.indiatoday.in/livetv", "https://indiatodaylive.akamaized.net/hls/live/2014320/indiatoday/indiatodaylive/playlist.m3u8"),
  c("aajtak", "Aaj Tak", "IN", "national", "https://www.aajtak.in/livetv", "https://aajtaklive-amd.akamaized.net/hls/live/2014416/aajtak/aajtaklive/playlist.m3u8", "hi"),
  c("geo", "Geo News", "PK", "national", "https://live.geo.tv/", "https://jk3lz82elw79-hls-live.5centscdn.com/newgeonews/07811dc6c422334ce36a09ff5cd6fe71.sdp/playlist.m3u8", "ur"),
  c("rthk32", "RTHK TV 32", "HK", "national", "https://www.rthk.hk/tv/dtt32", "https://rthktv32-live.akamaized.net/hls/live/2036819/RTHKTV32/master.m3u8", "zh"),
  c("awani", "Astro AWANI", "MY", "national", "https://www.astroawani.com/video-terkini", "https://d2idp3hzkhjpih.cloudfront.net/out/v1/4b85d9c2bf97413eb0c9fd875599b837/index.m3u8", "ms"),
  c("bernama", "Bernama TV", "MY", "national", "https://www.bernama.com/tv/", "https://bernama.live-s.cdn.bitgravity.com/cdn-live/_definst_/bernama/live/bernama_tv/playlist.m3u8", "ms"),
  c("metrotv", "Metro TV", "ID", "national", "https://www.metrotvnews.com/live", "https://edge.medcom.id/live-edge/smil:metro.smil/playlist.m3u8", "id"),
  c("cnnid", "CNN Indonesia", "ID", "national", "https://www.cnnindonesia.com/tv", "https://live.cnnindonesia.com/livecnn/smil:cnntv.smil/playlist.m3u8", "id"),
  c("arise", "Arise News", "NG", "national", "https://www.arise.tv/live/", "https://liveedge-arisenews.visioncdn.com/live-hls/arisenews/arisenews/arisenews_web/master.m3u8"),
  c("sabc", "SABC News", "ZA", "national", "https://www.sabcnews.com/sabcnews/live/", "https://sabconetanw.cdn.mangomolo.com/news/smil:news.stream.smil/master.m3u8"),
  c("tn", "TN Todo Noticias", "AR", "national", "https://tn.com.ar/envivo/24hs/", "https://mdstrm.com/live-stream-playlist/60b578b060947317de7b57ac.m3u8", "es"),
  c("milenio", "Milenio", "MX", "national", "https://www.milenio.com/mileniotv", "https://mdstrm.com/live-stream-playlist/610178c6db32c20cb9c57cc2.m3u8", "es"),
  c("24horas", "24 Horas TVN", "CL", "national", "https://www.24horas.cl/envivo", "https://mdstrm.com/live-stream-playlist/57d1a22064f5d85712b20dab.m3u8", "es"),

  // ---- cities and states
  c("cbsny", "CBS News New York", "US", "local", "https://www.cbsnews.com/newyork/live/", CBS("ny", "ec3897d58a9b45129a77d67aa247d136"), undefined, "New York"),
  c("cbsla", "CBS News Los Angeles", "US", "local", "https://www.cbsnews.com/losangeles/live/", CBS("la", "57b6c4534a164accb6b1872b501e0028"), undefined, "Los Angeles"),
  c("cbschi", "CBS News Chicago", "US", "local", "https://www.cbsnews.com/chicago/live/", CBS("chi", "b2fc0d5715d54908adf07f97d2616646"), undefined, "Chicago"),
  c("cbsbos", "CBS News Boston", "US", "local", "https://www.cbsnews.com/boston/live/", CBS("bos", "589d66ec6eb8434c96c28de0370d1326"), undefined, "Boston, Massachusetts"),
  c("cbssf", "CBS News Bay Area", "US", "local", "https://www.cbsnews.com/sanfrancisco/live/", CBS("sf", "dac63bd22e7a4c2ab7f1549c8c8ae90d"), undefined, "San Francisco, California"),
  c("cbsdal", "CBS News Texas", "US", "local", "https://www.cbsnews.com/texas/live/", CBS("dal", "ffa98bbf7d2b4c038c229bd4d9122708"), undefined, "Dallas, Texas"),
];

export const SCOPES: { id: Scope; label: string }[] = [
  { id: "global", label: "Worldwide" },
  { id: "national", label: "National" },
  { id: "local", label: "City & state" },
];

export const channelById = new Map(CHANNELS.map((ch) => [ch.id, ch]));
