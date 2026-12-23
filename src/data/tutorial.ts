export interface TutorialStep {
  id: string;
  speaker: string;
  title: string;
  text: string;
  tip: string;
}

export const VILA_AURORA_TUTORIAL: TutorialStep[] = [
  {
    id: 'welcome',
    speaker: 'Guia da Aurora',
    title: 'Bem-vindo à Vila Aurora',
    text: 'Saudações, jovem herói! Você está na praça central da Vila Aurora, protegida pela fonte sagrada e pelas muralhas do Vale de Aethelgard. Este guia rápido vai te orientar nos primeiros passos da sua jornada.',
    tip: 'Você pode avançar, repetir a narração ou pular o tutorial quando quiser.',
  },
  {
    id: 'move',
    speaker: 'Guia da Aurora',
    title: 'Movimento e Câmera',
    text: 'Para caminhar pela vila, use as teclas W, A, S e D no computador ou o joystick virtual no celular. Arraste a tela para girar a câmera e explorar todas as casas, torres e ruas pavimentadas.',
    tip: 'Dica: WASD / Joystick para mover • Arraste a tela para girar a câmera.',
  },
  {
    id: 'npcs',
    speaker: 'Guia da Aurora',
    title: 'Rei Aldric e Moradores',
    text: 'Aproxime-se do Rei Aldric e dos 15 moradores pela praça e pelo mercado até aparecer o botão Interagir. Marcadores dourados indicam missões, verdes indicam lojas e azuis indicam conversas e segredos.',
    tip: 'Dica: pressione G ou toque no botão Interagir perto de um NPC.',
  },
  {
    id: 'market',
    speaker: 'Guia da Aurora',
    title: 'Mercado e Salão da Guilda',
    text: 'Visite o Ferreiro Borin e a Botânica Lúmina perto das barracas para comprar armas, armaduras e poções. A leste da praça fica o Salão da Guilda, onde você pode entrar livremente e falar com a Mestra Íris.',
    tip: 'Dica: use o minimapa no canto superior para localizar NPCs e baús.',
  },
  {
    id: 'combat',
    speaker: 'Guia da Aurora',
    title: 'Combate e Habilidades',
    text: 'Ao sair da vila, enfrente monstros com ataques rápidos no clique ou tecla J, pesados no K, esquiva no Shift, defesa no B e pulo no Espaço. Use Q, E, R e F para conjurar suas habilidades elementais — incluindo poderes de fogo com brilho intenso!',
    tip: 'Dica: distribua pontos de atributo e talentos no menu de Habilidades.',
  },
  {
    id: 'lake',
    speaker: 'Guia da Aurora',
    title: 'Lago da Aurora e Fauna',
    text: 'A leste da ponte sul fica o Lago da Aurora. Cervo, filhote e raposa descansam nas margens e fogem se você chegar rápido demais. Se entrar na água funda, o personagem passa a nadar com menos velocidade e gera ondulações.',
    tip: 'Dica: procure o baú dourado escondido no terraço leste do lago!',
  },
  {
    id: 'ready',
    speaker: 'Guia da Aurora',
    title: 'Pronto para a Aventura!',
    text: 'Quando estiver preparado, fale com o Rei Aldric, atravesse o portão norte e siga a estrada até a arena do Rei Slime Esmeralda. Os portais também levam às demais regiões de Eternia. Boa jornada, herói!',
    tip: 'Você pode rever este tutorial a qualquer momento no menu de Pausa.',
  },
];
