/* PhotoView · Busca por conteúdo: dicionário português → inglês
   O modelo de busca por conteúdo (MobileCLIP) só entende inglês. Antes de procurar, as palavras em português
   viram inglês por este dicionário: objetos, lugares, animais, comidas, eventos, cores, clima e hora do dia.
   Expressões de várias palavras vêm primeiro ("pôr do sol" = "sunset"). Palavras que não estão aqui seguem
   como foram escritas (servem para quem já busca em inglês). Chaves sem acento e em minúsculas.
   Formato: "português=inglês" separados por "|"; um * no fim marca adjetivo (cor, tamanho), que vai antes do substantivo. */
const CS_DIC_TXT = [
  /* expressões */
  "por do sol=sunset|nascer do sol=sunrise|ceu estrelado=starry night sky|via lactea=milky way|lua cheia=full moon|arco iris=rainbow|arco-iris=rainbow",
  "bolo de aniversario=birthday cake|festa de aniversario=birthday party|aniversario=birthday|festa junina=brazilian june festival|fogos de artificio=fireworks|fogo de artificio=fireworks",
  "arvore de natal=christmas tree|ceia de natal=christmas dinner|papai noel=santa claus|ovo de pascoa=easter egg|ovos de pascoa=easter eggs|dia das bruxas=halloween",
  "festa de casamento=wedding party|vestido de noiva=wedding dress|bolo de casamento=wedding cake|formatura=graduation ceremony|cha de bebe=baby shower|batizado=baptism",
  "roda gigante=ferris wheel|montanha russa=roller coaster|parque de diversoes=amusement park|torre eiffel=eiffel tower|estatua da liberdade=statue of liberty|cristo redentor=christ the redeemer statue",
  "pao de acucar=sugarloaf mountain|campo de futebol=soccer field|jogo de futebol=soccer game|bola de futebol=soccer ball|piscina=swimming pool|quadra de tenis=tennis court",
  "sorvete de casquinha=ice cream cone|cachorro quente=hot dog|cachorro-quente=hot dog|batata frita=french fries|batatas fritas=french fries|pao de queijo=cheese bread",
  "cafe da manha=breakfast|frutos do mar=seafood|agua de coco=coconut water|suco de laranja=orange juice|taca de vinho=glass of wine|copo de cerveja=glass of beer",
  "carro antigo=vintage car|onibus escolar=school bus|bicicleta eletrica=electric bicycle|barco a vela=sailboat|navio de cruzeiro=cruise ship|estacao de trem=train station",
  "ar livre=outdoors|beira mar=seaside|fim de tarde=late afternoon|meio dia=noon|tempo ruim=bad weather|dia de chuva=rainy day|dia de sol=sunny day|ceu azul=blue sky",
  "a noite=at night|de noite=at night|de dia=daytime|por dentro=interior|vista aerea=aerial view|vista de cima=aerial view|selfie=selfie|retrato=portrait",
  /* lugares e paisagens */
  "praia=beach|praias=beach|mar=sea|oceano=ocean|onda=wave|ondas=waves|areia=sand|litoral=coast|costa=coast|ilha=island|baia=bay|lago=lake|lagoa=lagoon|rio=river|riacho=stream",
  "cachoeira=waterfall|cascata=waterfall|montanha=mountain|montanhas=mountains|serra=mountains|morro=hill|colina=hill|vale=valley|vulcao=volcano|caverna=cave|gruta=cave|penhasco=cliff",
  "floresta=forest|mata=forest|selva=jungle|bosque=woods|arvore=tree|arvores=trees|campo=field|pasto=pasture|fazenda=farm|sitio=farm|deserto=desert|duna=dune|dunas=dunes",
  "neve=snow|gelo=ice|geleira=glacier|trilha=hiking trail|estrada=road|rodovia=highway|rua=street|avenida=avenue|calcada=sidewalk|ponte=bridge|tunel=tunnel|porto=harbor|cais=pier|pier=pier",
  "cidade=city|centro=downtown|predio=building|predios=buildings|arranha-ceu=skyscraper|arranha ceu=skyscraper|casa=house|apartamento=apartment|janela=window|porta=door|telhado=roof",
  "igreja=church|catedral=cathedral|templo=temple|castelo=castle|palacio=palace|museu=museum|monumento=monument|estatua=statue|ruinas=ruins|farol=lighthouse|torre=tower|fonte=fountain",
  "parque=park|jardim=garden|praca=town square|mercado=market|feira=street market|loja=shop|shopping=shopping mall|restaurante=restaurant|bar=bar|cafe=coffee|cafeteria=cafe|hotel=hotel",
  "escola=school|aeroporto=airport|aviao=airplane|estacao=station|estadio=stadium|academia=gym|hospital=hospital|escritorio=office|cozinha=kitchen|sala=living room|quarto=bedroom|banheiro=bathroom",
  "varanda=balcony|quintal=backyard|churrasqueira=barbecue grill|piscinas=swimming pool|palco=stage|show=concert|teatro=theater|cinema=cinema|biblioteca=library|zoologico=zoo|aquario=aquarium",
  /* animais */
  "cachorro=dog|cachorros=dogs|cao=dog|caes=dogs|cachorrinho=puppy|filhote=puppy|gato=cat|gatos=cats|gatinho=kitten|passaro=bird|passaros=birds|ave=bird|aves=birds|pombo=pigeon",
  "papagaio=parrot|arara=macaw|tucano=toucan|beija-flor=hummingbird|beija flor=hummingbird|galinha=chicken|galo=rooster|pato=duck|ganso=goose|cisne=swan|coruja=owl|aguia=eagle|gaivota=seagull|pinguim=penguin",
  "cavalo=horse|cavalos=horses|vaca=cow|vacas=cows|boi=ox|touro=bull|porco=pig|ovelha=sheep|cabra=goat|coelho=rabbit|hamster=hamster|tartaruga=turtle|jabuti=tortoise|peixe=fish|peixes=fish",
  "macaco=monkey|leao=lion|tigre=tiger|elefante=elephant|girafa=giraffe|zebra=zebra|urso=bear|lobo=wolf|raposa=fox|veado=deer|capivara=capybara|jacare=alligator|cobra=snake|lagarto=lizard|sapo=frog",
  "borboleta=butterfly|abelha=bee|formiga=ant|aranha=spider|joaninha=ladybug|golfinho=dolphin|baleia=whale|tubarao=shark|caranguejo=crab|polvo=octopus|estrela-do-mar=starfish|animal=animal|animais=animals",
  /* comidas e bebidas */
  "comida=food|prato=dish|almoco=lunch|jantar=dinner|lanche=snack|bolo=cake|bolos=cakes|torta=pie|doce=dessert|doces=sweets|brigadeiro=chocolate truffles|chocolate=chocolate|sorvete=ice cream",
  "pizza=pizza|hamburguer=hamburger|sanduiche=sandwich|pao=bread|queijo=cheese|ovo=egg|ovos=eggs|salada=salad|sopa=soup|macarrao=pasta|massa=pasta|arroz=rice|feijao=beans|feijoada=feijoada black bean stew",
  "churrasco=barbecue|carne=meat|frango=chicken meat|peixe assado=grilled fish|sushi=sushi|camarao=shrimp|batata=potato|milho=corn|pipoca=popcorn|tapioca=tapioca|acai=acai bowl|coxinha=brazilian coxinha snack",
  "fruta=fruit|frutas=fruits|banana=banana|maca=apple|laranja=orange|limao=lemon|morango=strawberry|uva=grapes|abacaxi=pineapple|melancia=watermelon|manga=mango|coco=coconut|legumes=vegetables|verduras=vegetables",
  "bebida=drink|agua=water|suco=juice|cerveja=beer|vinho=wine|caipirinha=caipirinha cocktail|drinque=cocktail|refrigerante=soda|leite=milk|cha=tea|xicara=cup|garrafa=bottle|copo=glass",
  /* objetos */
  "carro=car|carros=cars|moto=motorcycle|motocicleta=motorcycle|bicicleta=bicycle|bike=bicycle|onibus=bus|caminhao=truck|trem=train|metro=subway|barco=boat|barcos=boats|veleiro=sailboat|navio=ship|lancha=speedboat",
  "helicoptero=helicopter|balao=balloon|baloes=balloons|bola=ball|brinquedo=toy|brinquedos=toys|boneca=doll|livro=book|livros=books|celular=phone|computador=computer|notebook=laptop|televisao=television|tv=television",
  "camera=camera|relogio=clock|oculos=glasses|chapeu=hat|bone=cap|mochila=backpack|mala=suitcase|guarda-chuva=umbrella|guarda chuva=umbrella|cadeira=chair|mesa=table|sofa=sofa|cama=bed|vela=candle|velas=candles",
  "presente=gift|presentes=gifts|flor=flower|flores=flowers|rosa=rose|girassol=sunflower|planta=plant|plantas=plants|cacto=cactus|folha=leaf|folhas=leaves|grama=grass|pedra=rock|pedras=rocks|concha=seashell",
  "barraca=tent|fogueira=campfire|lareira=fireplace|bandeira=flag|placa=sign|grafite=graffiti|pintura=painting|desenho=drawing|escultura=sculpture|instrumento=musical instrument|violao=guitar|guitarra=electric guitar|piano=piano",
  "documento=document|papel=paper|recibo=receipt|nota fiscal=receipt|captura de tela=screenshot|print=screenshot|tela=screen|mapa=map|ingresso=ticket|passaporte=passport|dinheiro=money|cartao=card",
  /* pessoas e eventos (sem reconhecer quem: só o que aparece) */
  "bebe=baby|crianca=child|criancas=children|menino=boy|menina=girl|familia=family|amigos=friends|grupo=group of people|multidao=crowd|casal=couple|noiva=bride|noivo=groom|casamento=wedding",
  "festa=party|natal=christmas|reveillon=new year's eve|ano novo=new year|carnaval=carnival|pascoa=easter|viagem=travel|ferias=vacation|passeio=outing|piquenique=picnic|acampamento=camping|show de musica=music concert",
  "futebol=soccer|esporte=sport|corrida=running race|natacao=swimming|surfe=surfing|surf=surfing|esqui=skiing|patins=roller skates|skate=skateboard|pescaria=fishing|pesca=fishing|danca=dance|jogo=game",
  /* cores */
  "vermelho=red*|vermelha=red*|azul=blue*|verde=green*|amarelo=yellow*|amarela=yellow*|laranja escuro=dark orange*|roxo=purple*|roxa=purple*|lilas=lilac*|rosa claro=light pink*|cor de rosa=pink*|rosado=pink*",
  "preto=black*|preta=black*|branco=white*|branca=white*|cinza=gray*|marrom=brown*|dourado=golden*|dourada=golden*|prateado=silver*|bege=beige*|colorido=colorful*|colorida=colorful*|preto e branco=black and white*",
  "japonesa=japanese*|japones=japanese*|italiana=italian*|italiano=italian*|brasileira=brazilian*|brasileiro=brazilian*|chinesa=chinese*|chines=chinese*|mexicana=mexican*|mexicano=mexican*|arabe=arabic*|caseira=homemade*|caseiro=homemade*",
  "escuro=dark*|escura=dark*|claro=bright*|clara=bright*|grande=big*|pequeno=small*|pequena=small*|velho=old*|velha=old*|antigo=old*|antiga=old*|novo=new*|nova=new*|bonito=beautiful*|bonita=beautiful*",
  /* clima e tempo */
  "chuva=rain|chuvoso=rainy*|chovendo=raining|tempestade=storm|raio=lightning|relampago=lightning|nuvem=cloud|nuvens=clouds|nublado=cloudy*|neblina=fog|nevoa=mist|sol=sun|ensolarado=sunny*|calor=hot summer day",
  "frio=cold winter day|inverno=winter|verao=summer|outono=autumn|primavera=spring|vento=wind|ceu=sky|lua=moon|estrelas=stars|estrela=star|arco-iris=rainbow|geada=frost|nevando=snowing",
  /* hora do dia */
  "noite=night|madrugada=night|manha=morning|tarde=afternoon|entardecer=dusk|anoitecer=dusk|amanhecer=dawn|alvorada=dawn|crepusculo=twilight|dia=day",
].join("|");
const CS_DIC = new Map(CS_DIC_TXT.split("|").map(s => s.split("=")));
/* palavras de ligação: somem, viram "with"/"in"/"at" ou invertem a ordem ("bolo de chocolate" = "chocolate cake") */
const CS_LINK = { com: "with", e: "and", na: "in the", no: "in the", nas: "in the", nos: "in the", em: "in", ao: "at the", a: "", o: "", os: "", as: "", um: "a", uma: "a", sem: "without", sobre: "on", perto: "near" };
const CS_OF = new Set(["de", "do", "da", "dos", "das"]);
/* formas no singular para procurar no dicionário ("cachorros" → "cachorro", "animais" → "animal") */
const csSing = s => [s.replace(/oes$|aes$/, "ao"), s.replace(/is$/, "l"), s.replace(/ns$/, "m"), s.replace(/es$/, ""), s.replace(/s$/, "")];
const csInDic = t => CS_DIC.has(t) || csSing(t).some(x => CS_DIC.has(x));
/* português → inglês: "cachorro na praia" → "dog in the beach"; "carro vermelho" → "red car"; "bolo de chocolate" → "chocolate cake" */
function csTranslate(q) {
  const w = norm(q).replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter(Boolean);
  const out = [];   /* [{ en, adj, of }] */
  let ofNext = false;
  for (let i = 0; i < w.length;) {
    let hit = null, n = 0;
    for (let k = Math.min(4, w.length - i); k >= 1 && !hit; k--) {
      const ph = w.slice(i, i + k).join(" ");
      if (CS_DIC.has(ph)) { hit = CS_DIC.get(ph); n = k; }
      else if (k === 1) for (const s of csSing(ph)) if (s !== ph && CS_DIC.has(s)) { hit = CS_DIC.get(s); n = 1; break; }
    }
    if (!hit) {
      const x = w[i]; n = 1;
      if (CS_OF.has(x)) { if (out.length) ofNext = true; i++; continue; }
      if (x in CS_LINK) { if (CS_LINK[x]) out.push({ en: CS_LINK[x], link: true }); i++; continue; }
      hit = x;
    }
    const adj = hit.endsWith("*"), en = adj ? hit.slice(0, -1) : hit;
    const it = { en, adj };
    /* "A de B" → "B A" */
    if (ofNext && out.length && !adj) { let j = out.length - 1; while (j > 0 && out[j - 1].adj) j--; out.splice(j, 0, it); }
    /* adjetivo depois do substantivo ("carro vermelho") vai para antes dele */
    else if (adj && out.length && !out[out.length - 1].adj && !out[out.length - 1].link) out.splice(out.length - 1, 0, it);
    else out.push(it);
    ofNext = false; i += n;
  }
  return out.map(x => x.en).join(" ").replace(/\s+/g, " ").trim();
}
/* palavras em inglês que o modelo entende: as do próprio dicionário e as de ligação. Quem digita em inglês não vê a dica */
const CS_EN = new Set([...[...CS_DIC.values()].join(" ").replace(/\*/g, "").split(/\s+/), "the", "a", "an", "of", "in", "on", "at", "with", "and", "photo", "picture", "near", "under", "without", "some", "my", "our"]);
/* palavras da busca que não estão no dicionário nem são inglês conhecido (para a dica "Não conheço…") */
function csUnknown(q) {
  return q.trim().split(/\s+/).filter(w => { const n = norm(w).replace(/[^\p{L}\p{N}'-]/gu, "");
    return n && !/^\d+$/.test(n) && !csInDic(n) && !CS_OF.has(n) && !(n in CS_LINK) && !CS_EN.has(n) && !CS_EN.has(n.replace(/s$/, "")); })
    .filter(w => !CS_DIC_TXT.includes("|" + norm(w) + " ") && !CS_DIC_TXT.includes(" " + norm(w) + "="));   /* parte de uma expressão ("pôr", "sol") */
}
