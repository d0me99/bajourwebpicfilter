/**
 * Hand-picked bajour.ch photos for the portfolio's tests: the look in every «Bildfarbe»
 * («CI im Härtetest», `LOOK_CASES`) and the person cut-out
 * («Freistellen im Härtetest», `CUT_CASES`).
 * Hand-picked bajour.ch photos for the portfolio's cut-out test («Freistellen im Härtetest»):
 * where the person cut-out works well and where it is still unclear. Chosen by looking at the
 * result on recent articles; the photo is referenced by its URL on the media server.
 */
export interface CutCase {
  /** Article slug on bajour.ch, for the link. */
  slug: string
  /** Photo URL as the article payload gives it. */
  img: string
  verdict: 'gut' | 'unklar'
  title: string
  note: string
}

export const CUT_CASES: CutCase[] = [
  {
    slug: 'sp-grossraetinnen-fordern-besseren-zugang-zu-verhuetungsmitteln',
    img: 'https://media-bajour.wepublish.cloud/9697cc3b-e3f4-4b14-b4ca-51233acc5b83?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22,%22position%22:%22top%22%7D&quality=80&sig=pm-OubmnAhk-PvYcvl62I7MDE3bnoMcIDt0MoCF2BL5Az0vIsYip1vJjRfhRsXSPQChDqaSmMs_5dAdBVRCTCw',
    verdict: 'gut',
    title: 'Porträt vor Farbfläche',
    note: 'Der Idealfall: klare Kante, ruhiger Hintergrund. Gesicht und Hemd werden deutlich lesbarer, der rote Grund bleibt grob.'
  },
  {
    slug: 'fdp-grossrat-johannes-barth-tritt-zurueck',
    img: 'https://media-bajour.wepublish.cloud/wrN92iYULfL5DHi?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=jXqMJ-e6gf45EL6oHPcGI4m6S6vSpb8j01_-aoi9QkLVXQcwo3F4L0MO3k4lv1lqeZ-UYgR4BTDi6GsK9aE-AA',
    verdict: 'gut',
    title: 'Person vor Menschenmenge',
    note: 'Nur die Hauptperson wird fein, die Leute im Hintergrund bleiben grob. So trennt der Raster Vorder- und Hintergrund, wie es ein Fotograf mit Unschärfe tut.'
  },
  {
    slug: 'grieder-schwestern',
    img: 'https://media-bajour.wepublish.cloud/01a2533a-d96c-768a-b143-62d332bfa5ee?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=5n935pXTO3qK4iZ8a3KQONAiThU5F1Q7XNsbpfFYsnkAd-3nCQNguT3kPJT5qTSG1ZyPI-Y7Vutn7G9BI2WhDA',
    verdict: 'gut',
    title: 'Zwei Personen draussen',
    note: 'Beide Personen werden erkannt, auch neben dem Baum. Das Grün bleibt im groben Raster.'
  },
  {
    slug: 'angst-im-wettstein-es-kommt-kein-kind-mehr-alleine-zur-schule',
    img: 'https://media-bajour.wepublish.cloud/01a23c84-6409-717f-86dd-58e75e840b6b?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=Wq-jWQKnphQoyufPJXymXC8g8ForNideeegno7VHYTRgFGfavADM2YLaNWXBRP1AuIVLZn5Zp-ktrz304tJ9DQ',
    verdict: 'gut',
    title: 'Kinder von hinten',
    note: 'Es braucht kein Gesicht: Die Figuren werden auch von hinten erkannt und heben sich ab.'
  },
  {
    slug: 'fan-der-woche-noti',
    img: 'https://media-bajour.wepublish.cloud/01a242ba-31f7-76d2-a988-d548eae28b29?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=JjCvoxAQp7N_gQUPLP95lQ-kKU_8qzScLsnFpFvoHCagmD2zzHquvVF38N1MPsuCdgE4rruAdZETy9KAJmQUAQ',
    verdict: 'gut',
    title: 'Unruhiger Hintergrund mit Schrift',
    note: 'Die Schrift im Hintergrund bleibt grob, die Person mit Mütze wird klar.'
  },
  {
    slug: 'fraufasnacht-kaempft-auf-instagram-gegen-sexismus-an-der-basler-fasnacht',
    img: 'https://media-bajour.wepublish.cloud/01a2425f-4b70-719a-a3ed-1a4e4897c737?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=ADBc8bqYSVBRk26PFHNW8I7uugyJQ8JfeWtnOjSNFVLrYOdJPNMaEoeGIyDyGhxIuC0lnO5SflzsBO5x7q0NDQ',
    verdict: 'gut',
    title: 'Person mit Schild vor dem Gesicht',
    note: 'Was die Person hält, gilt als Teil von ihr. Hier passt das, das Schild ist die Aussage des Bildes.'
  },
  {
    slug: 'baslerin-des-tages-katja-christ',
    img: 'https://media-bajour.wepublish.cloud/01a23957-d0fa-72da-ac72-029ef2d72eb8?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=GyprhqfhOYvUeBVWXjE9TgAgJCE6iW4uMeWgf_HfW7TfNAdcEWQsJGCeUBRflaEA6mCnI-7vjusXUyHUNI5bAQ',
    verdict: 'gut',
    title: 'Person in einem Umzug',
    note: 'Die Hauptperson wird fein. Teile der Nachbarn werden es auch, weil sie den Umriss berühren. Im Gewusel fällt das kaum auf.'
  },
  {
    slug: 'sexismus-an-der-fasnacht-wer-uebernimmt-die-verantwortung',
    img: 'https://media-bajour.wepublish.cloud/01a25663-8c84-73e5-8b73-eecce5eaa797?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=AFGabIVl-ITvEms-WphP9Fvob_9n8qDB_2C6UdjWhp3lfYmbrxZ1QtccLgc6XHKjQKtNb0JDIPcQkOsBh1asBA',
    verdict: 'unklar',
    title: 'Fasnacht: Larven und Kostüme',
    note: 'Die Frau in Rot wird erkannt, die Waggis mit Larven nicht: Kostüme und Masken sind für das Modell keine Menschen. Bei Fasnachtsbildern ist das Freistellen unzuverlässig.'
  },
  {
    slug: 'basler-superblocks-erfuellen-standards-nur-teilweise',
    img: 'https://media-bajour.wepublish.cloud/2e0a4258-030c-44e4-92f6-ab4d25285aea?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=yWKD9eYrMzNl7TgjXv7PfFAeteMMnMBfRq73P20p8jISqbG5082T9YORrGcwmCWZE7tCjb5aRJgc1K7XIKuMBg',
    verdict: 'unklar',
    title: 'Gruppe in mittlerer Distanz',
    note: 'Nicht alle Personen werden gleich behandelt: Einige werden fein, andere nur halb. Bei Gruppen wirkt das zufällig. Frage: Bei Gruppen lieber gar nicht freistellen?'
  },
  {
    slug: 'schulwegsicherheit-sp-grossraetin-fordert-antworten-vom-regierungsrat',
    img: 'https://media-bajour.wepublish.cloud/01a2121b-4b19-72d3-a089-46d2322c3954?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=_HUzwzwuRKbhFfB3kdbRez4HTwHqAFfF9kq0vFsCaSRS_yvrsAXuee3NlHNQjHk3JmDpJrsOxVJqrTfwcD1XCg',
    verdict: 'unklar',
    title: 'Totale mit kleinen Figuren',
    note: 'Die Kinder sind so klein, dass der Unterschied kaum sichtbar ist. Der Raster ist hier ohnehin schon fein (Einstellungsgrösse). Freistellen bringt bei Totalen nichts.'
  },
  {
    slug: 'einkaufstaschen-so-kannst-du-sie-wiederverwenden',
    img: 'https://media-bajour.wepublish.cloud/a7eed38c-ddd2-47f6-b771-4f4bcd633c5e?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=VHOwv37wo7AH91d2yyki5d4pQfeyWi4zwNJmA-5BUCjCU19s3cSq5vVkJu0UOfTIeQHc3kXId3wv6ROyIWGjAQ',
    verdict: 'unklar',
    title: 'Nahaufnahme, die das Bild füllt',
    note: 'Die Person füllt fast das ganze Bild, also wird fast alles fein. Der grobe Raster, das Markenzeichen des Looks, verschwindet. Frage: Bei Nahaufnahmen ausschalten?'
  },
  {
    slug: 'einkaufstaschen-so-kannst-du-sie-wiederverwenden',
    img: 'https://media-bajour.wepublish.cloud/01a23967-9465-756e-a6c5-a560a2758f9c?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=V5BmAoSmmBTG-4NX_YL0Yk1Ve2PqsiPHtLALWoq0-nttOjTsf8SROE9ery03GE62ZTpRKxmTfuBz7AFWJBcnCw',
    verdict: 'unklar',
    title: 'Nur eine Hand im Bild',
    note: 'Eine Hand allein reicht für «Mensch gefunden». Sie wird zum feinen Fleck in einem sonst groben Bild, das wirkt wie ein Fehler.'
  },
  {
    slug: 'fraufasnacht-kaempft-auf-instagram-gegen-sexismus-an-der-basler-fasnacht',
    img: 'https://media-bajour.wepublish.cloud/01a24261-b66a-77ef-84e4-450365fd65fc?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=GlMhzuHDcrR7DYzjPo_RNxnVgmj-yx8e_fdTesSuCXRiBRe_BJRlo8WGT4jtqDnD_COU5_3lxolvB6MOh7NnBA',
    verdict: 'unklar',
    title: 'Fehlalarm: Schild auf dem Tisch',
    note: 'Auf dem Bild ist kein Mensch, trotzdem wird das Mund-Schild als Person erkannt und fein gerastert.'
  },
  {
    slug: 'luca-urgese-ueber-die-wachsenden-staatsschulden',
    img: 'https://media-bajour.wepublish.cloud/01a24203-b8ff-74cc-940c-eb8c5c6e3075?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=gYKjdIjG9_SDZ8qn6eN0MpbEWS9BR5rdxfiVVBzkHqhN66FRnxMSGu5Nk-eNtYux4zDikTATRU3ZWi9MuVVvBw',
    verdict: 'unklar',
    title: 'Collage mit Porträt im Kreis',
    note: 'Das Porträt im Kreis wird freigestellt, die Kreisform der Grafik aber nicht. Bei fertigen Grafiken und Collagen sollte Freistellen aus bleiben.'
  },
  {
    slug: 'rita-rossi',
    img: 'https://media-bajour.wepublish.cloud/01a24d37-8083-76d8-ba55-8f1395b5ee9b?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=vINTDJbKfftm5tDZus7F83aKeQpOfXewNvUM1WYYET2RatQT8N_et2vo6EKBSsnVX5OfxEexcWpCpEuTDMA2BQ',
    verdict: 'unklar',
    title: 'Screenshot mit Schrift',
    note: 'Die Personen werden erkannt, aber der feine Raster zeigt die geringe Auflösung des Screenshots umso deutlicher.'
  }
]

/** Photos that show where the look holds up and where it struggles, in every «Bildfarbe». */
export const LOOK_CASES: CutCase[] = [
  {
    slug: 'sp-grossraetinnen-fordern-besseren-zugang-zu-verhuetungsmitteln',
    img: 'https://media-bajour.wepublish.cloud/01a255cc-7034-740c-946a-8698eb43952e?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=YcZ5L18zcyouhNkIIHvCVWYKOX55JLvCtNCwXN-gKmtZuON64RfqOUDhFoV7hROi_L2t7rqm9edV0ms1CbDSCg',
    verdict: 'gut',
    title: 'Stillleben in kräftigen Farben',
    note: 'Hier ist der Look zu Hause: grosse Farbflächen, klare Formen. In allen drei Bildfarben stark, das grobe Fenster wirkt wie ein bewusster Bildausschnitt.'
  },
  {
    slug: 'pickles-richtig-aufbewahren',
    img: 'https://media-bajour.wepublish.cloud/01a25351-bd6f-7480-8d9a-3837e6805e9d?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=CoYkV7ZAB6yAUNoAS3458zADMA8KZuN9prNu_InEBwqIqGFGPwM5PXOBKWU09DPRFwLYHbG235FljU3npX6uCg',
    verdict: 'gut',
    title: 'Muster: Gläser im Regal',
    note: 'Wiederholung und Raster verstärken sich gegenseitig. Auch in der Palette bleibt jedes Glas lesbar.'
  },
  {
    slug: 'schulwegsicherheit-sp-grossraetin-fordert-antworten-vom-regierungsrat',
    img: 'https://media-bajour.wepublish.cloud/01a2121b-4b19-72d3-a089-46d2322c3954?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=_HUzwzwuRKbhFfB3kdbRez4HTwHqAFfF9kq0vFsCaSRS_yvrsAXuee3NlHNQjHk3JmDpJrsOxVJqrTfwcD1XCg',
    verdict: 'gut',
    title: 'Figuren vor hellem Himmel',
    note: 'Klare Silhouetten tragen jeden Raster. Die Einstellungsgrösse sorgt hier für feine Punkte, die Kinder bleiben erkennbar.'
  },
  {
    slug: 'angst-im-wettstein-es-kommt-kein-kind-mehr-alleine-zur-schule',
    img: 'https://media-bajour.wepublish.cloud/01a23c84-6409-717f-86dd-58e75e840b6b?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=Wq-jWQKnphQoyufPJXymXC8g8ForNideeegno7VHYTRgFGfavADM2YLaNWXBRP1AuIVLZn5Zp-ktrz304tJ9DQ',
    verdict: 'gut',
    title: 'Kräftige Farbe im Motiv',
    note: 'Das Pink der Mützen und Taschen trägt durch alle Varianten, in der Palette sogar am stärksten.'
  },
  {
    slug: 'einkaufstaschen-so-kannst-du-sie-wiederverwenden',
    img: 'https://media-bajour.wepublish.cloud/a7eed38c-ddd2-47f6-b771-4f4bcd633c5e?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=VHOwv37wo7AH91d2yyki5d4pQfeyWi4zwNJmA-5BUCjCU19s3cSq5vVkJu0UOfTIeQHc3kXId3wv6ROyIWGjAQ',
    verdict: 'gut',
    title: 'Nahaufnahme mit Ausdruck',
    note: 'Grosse Formen, viel Kontrast: Die Geste bleibt in jeder Bildfarbe sofort lesbar.'
  },
  {
    slug: 'ldp-kritisiert-verlaengerung-des-provisoriums-auf-dem-erlenmattplatz',
    img: 'https://media-bajour.wepublish.cloud/01a2403b-5c36-73c8-8ab4-8f459fac2b54?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=GiKR34uLRZjlATWtllfa3Lw0TLhcHwXaJbtuw1DKk32YoQFJuU-uDQAFJxB8lMC_Ws4RWmrnTXZBKjwGkz0HDg',
    verdict: 'gut',
    title: 'Luftbild, Architektur',
    note: 'Linien und Flächen werden zur Grafik. Ein Bild, das im Look besser aussieht als im Original.'
  },
  {
    slug: 'sp-grossraetinnen-fordern-besseren-zugang-zu-verhuetungsmitteln',
    img: 'https://media-bajour.wepublish.cloud/01a25667-54eb-7627-b0d2-1e39734a4317?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=HYx0NdxKbxnBQnxwyCaLgVKXlK4s8YhiF8wuZXN6l4SGSMJP9HyjX_qbUOV9GKgc0ow7aaRaWd-trKbwuX2ZAA',
    verdict: 'unklar',
    title: 'Grobes Fenster auf dem Gesicht',
    note: 'Das Fenster wird dorthin gelegt, wo das Bild am meisten Struktur hat, hier mitten aufs Gesicht. Bei Porträts verdeckt es genau das Wichtigste. Vorschlag: Bei Porträts das Fenster von Gesichtern fernhalten.'
  },
  {
    slug: 'schulwegsicherheit-sp-grossraetin-fordert-antworten-vom-regierungsrat',
    img: 'https://media-bajour.wepublish.cloud/01a25684-55c0-73bf-baa1-e3852bb8a864?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=FA0vaWM04PPLpn6LymQmhcTyHpstnO_-EEGOmdNnE6KW992oQRgvAevXUSPvYKl-YrlVbjdkVSI3RvDi_Ug-Bg',
    verdict: 'unklar',
    title: 'Doppeltes Gesicht in «echten Farben»',
    note: 'Im Rasterfilm (echte Farben) zeigt das Fenster eine vergrösserte Stelle. Liegt sie auf dem Gesicht, ist die Person zweimal zu sehen. Das irritiert.'
  },
  {
    slug: 'fdp-grossrat-johannes-barth-tritt-zurueck',
    img: 'https://media-bajour.wepublish.cloud/wrN92iYULfL5DHi?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=jXqMJ-e6gf45EL6oHPcGI4m6S6vSpb8j01_-aoi9QkLVXQcwo3F4L0MO3k4lv1lqeZ-UYgR4BTDi6GsK9aE-AA',
    verdict: 'unklar',
    title: 'Palette: Fenster als Farbblock',
    note: 'In der Palette wird das Fenster zum pinken Block über der Hauptperson. Grafisch stark, aber die Person verschwindet halb.'
  },
  {
    slug: 'sauna-in-basel-von-geheimtipp-bis-guenstigem-angebot',
    img: 'https://media-bajour.wepublish.cloud/01a24090-88a9-7079-a318-2272ddf2edab?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=dHRl5Psi3Ms2fpcS3hNUyfI2PgMUb2EpIsqFP2OVWFmEXuCKlCd0aVErlmDPkkI6ziPxOG2pw04Zt2A6XUisDg',
    verdict: 'unklar',
    title: 'Nachtbild',
    note: 'Dunkle Fotos saufen im Farbraster und in echten Farben fast ganz ab. Nur die Palette hält das Bild zusammen. Frage: Bei dunklen Bildern automatisch auf die Palette wechseln?'
  },
  {
    slug: 'socin-haus-russano-findet-antworten-des-buergerrats-unbefriedigend',
    img: 'https://media-bajour.wepublish.cloud/01a2374c-7c40-71ac-aa91-40986b84052f?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=ScQ3eciOsbP6L4hVBscaNt-bbY2i4Nry7y7gWoIgZ538y5yRYrnWKjV5OlXdy6CQ9Ay_6S0Oy1b5U992SCDsDA',
    verdict: 'unklar',
    title: 'Helle Fassade, viel Himmel',
    note: 'Überbelichtete Flächen werden fast weiss, der Raster verliert sich. Wirkt blass gegenüber den anderen Bildern im Feed.'
  },
  {
    slug: 'soll-der-import-von-foie-gras-verboten-werden',
    img: 'https://media-bajour.wepublish.cloud/01a23c8e-a2ed-742e-af38-ca71ae90bffa?resize=%7B%22width%22:1500,%22withoutEnlargement%22:true,%22fit%22:%22cover%22%7D&quality=80&sig=1lb-jB4elzayFXjU-AGMVqwpNd1cKybjNKE3bq5_Hc_tpBhJUPVThSxMfGKzm0XM1v5lqK0wpycet2ORxEExCQ',
    verdict: 'unklar',
    title: 'Grafik mit Text im Bild',
    note: 'Schrift im Foto wird zerrastert und unleserlich. Fertige Grafiken (Titelbilder mit Frage, Plakate) sollten «Original behalten».'
  }
]
