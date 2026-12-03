/* =========================================================
   FitBy: fitby.js
   Etapa 1: navegação entre telas
   Etapa 2: cadastro de exercícios + LocalStorage
   Etapa 3: grupos musculares, editar e excluir
   Etapa 4: concluir exercícios e histórico
   Etapa 5: dias da semana e calendário semanal
   Etapa 6: dashboard (tela Início)
   ========================================================= */

/* ---------- 1. Estado e armazenamento ---------- */
const CHAVE_STORAGE = "fitby_dados";

let estado = {
  exercicios: [],
  historico: [],
};

// Id do exercício que está sendo editado (null = cadastrando um novo)
let idEmEdicao = null;

function salvar() {
  try {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(estado));
  } catch (erro) {
    console.error("FitBy: não foi possível salvar os dados.", erro);
  }
}

function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE_STORAGE);
    if (!bruto) return;
    const dados = JSON.parse(bruto);
    estado.exercicios = Array.isArray(dados.exercicios) ? dados.exercicios : [];
    estado.historico = Array.isArray(dados.historico) ? dados.historico : [];
  } catch (erro) {
    console.error("FitBy: não foi possível ler os dados salvos.", erro);
  }
}

/* ---------- 2. Ações ---------- */
function gerarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Datas no formato AAAA-MM-DD (usa o fuso do aparelho)
function paraISO(data) {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return data.getFullYear() + "-" + mes + "-" + dia;
}

function hojeISO() {
  return paraISO(new Date());
}

function horaAtual() {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// O exercício conta como concluído só se foi concluído HOJE.
// No dia seguinte ele volta sozinho para "pendente".
function estaConcluido(ex) {
  return ex.concluidoEm === hojeISO();
}

function adicionarExercicio(dados) {
  estado.exercicios.unshift({
    id: gerarId(),
    ...dados,
    concluidoEm: null, // data (AAAA-MM-DD) da última conclusão
  });
  salvar();
  renderizarExercicios();
  renderizarCalendario();
  renderizarDashboard();
}

function atualizarExercicio(id, dados) {
  const ex = estado.exercicios.find((e) => e.id === id);
  if (!ex) return;
  if (ex.series !== dados.series) {
    ex.concluidoEm = null;
    ex.progresso = { data: hojeISO(), series: 0 };
    estado.historico = estado.historico.filter(
      (h) => !(h.exercicioId === id && h.data === hojeISO())
    );
  }
  Object.assign(ex, dados);
  salvar();
  renderizarExercicios();
  renderizarCalendario();
  renderizarDashboard();
}

function excluirExercicio(id) {
  const ex = estado.exercicios.find((e) => e.id === id);
  if (!ex) return;
  if (!confirm('Excluir "' + ex.nome + '"?')) return;

  estado.exercicios = estado.exercicios.filter((e) => e.id !== id);
  if (idEmEdicao === id) sairDaEdicao();
  salvar();
  renderizarExercicios();
  renderizarCalendario();
  renderizarDashboard();
}

function alternarConclusao(id) {
  const ex = estado.exercicios.find((e) => e.id === id);
  if (!ex) return;
  const hoje = hojeISO();

  if (estaConcluido(ex)) {
    // Desmarcar: tira também o registro de hoje do histórico
    ex.concluidoEm = null;
    estado.historico = estado.historico.filter(
      (h) => !(h.exercicioId === id && h.data === hoje)
    );
  } else {
    // Marcar: guarda uma cópia dos dados no histórico (mais novo primeiro)
    ex.concluidoEm = hoje;
    estado.historico.unshift({
      id: gerarId(),
      exercicioId: id,
      nome: ex.nome,
      grupoMuscular: ex.grupoMuscular,
      data: hoje,
      hora: horaAtual(),
    });
    estado.historico = estado.historico.slice(0, 200);
  }

  salvar();
  renderizarExercicios();
  renderizarHistorico();
  renderizarCalendario();
  renderizarDashboard();
}

/* ---------- 3. Renderização ---------- */
const GRUPOS = ["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Antebraços", "Glúteos", "Quadríceps", "Abdômen", "Cardio", "Outro"];
// Dias da semana na ordem de exibição. "n" segue o JavaScript: 0 = domingo ... 6 = sábado
const DIAS = [
  { n: 1, curto: "Seg", longo: "Segunda-feira" },
  { n: 2, curto: "Ter", longo: "Terça-feira" },
  { n: 3, curto: "Qua", longo: "Quarta-feira" },
  { n: 4, curto: "Qui", longo: "Quinta-feira" },
  { n: 5, curto: "Sex", longo: "Sexta-feira" },
  { n: 6, curto: "Sáb", longo: "Sábado" },
  { n: 0, curto: "Dom", longo: "Domingo" },
];
const NOMES_TIPO = { composto: "Composto", isolado: "Isolado" };
const ORDEM_TIPO = { composto: 0, isolado: 1 };
const listaExercicios = document.getElementById("lista-exercicios");

function criarSelo(texto, classe) {
  const selo = document.createElement("span");
  selo.className = "selo " + classe;
  selo.textContent = texto;
  return selo;
}

function criarBotao(texto, acao, id, classeExtra) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "botao-pequeno " + classeExtra;
  botao.textContent = texto;
  botao.dataset.acao = acao;
  botao.dataset.id = id;
  return botao;
}

// 90 -> "1 min 30 s", 120 -> "2 min", 45 -> "45 s"
function formatarDescanso(segundos) {
  if (segundos < 60) return segundos + " s";
  const min = Math.floor(segundos / 60);
  const resto = segundos % 60;
  return resto ? min + " min " + resto + " s" : min + " min";
}

// [1, 4] -> "Seg, Qui"
function resumoDias(dias) {
  if (!Array.isArray(dias) || dias.length === 0) return "";
  const nomes = DIAS.filter((d) => dias.includes(d.n)).map((d) => d.curto);
  return nomes.length === 7 ? "Todos os dias" : nomes.join(", ");
}

// "3 séries · Descanso 1 min · Seg, Qui"
function descreverExercicio(ex, comDias) {
  const partes = [];
  if (ex.series) partes.push(ex.series + (ex.series === 1 ? " série" : " séries"));
  if (ex.descansoSeg) partes.push("Descanso " + formatarDescanso(ex.descansoSeg));
  if (comDias && resumoDias(ex.diasSemana)) partes.push(resumoDias(ex.diasSemana));
  return partes.join(" · ");
}

function criarCartao(ex) {
  const cartao = document.createElement("article");
  cartao.className = "card exercicio";

  const nome = document.createElement("h4");
  nome.className = "exercicio__nome";
  nome.textContent = ex.nome;

  const selos = document.createElement("div");
  selos.className = "exercicio__selos";
  if (NOMES_TIPO[ex.tipo]) {
    selos.append(criarSelo(NOMES_TIPO[ex.tipo], "selo--" + ex.tipo));
  }

  const acoes = document.createElement("div");
  acoes.className = "exercicio__acoes";
  const concluido = estaConcluido(ex);
  if (concluido) cartao.classList.add("exercicio--concluido");

  const btnConcluir = criarBotao(
    concluido ? "✓ Concluído" : "Concluir",
    "concluir",
    ex.id,
    concluido ? "botao-pequeno--feito" : "botao-pequeno--concluir"
  );
  btnConcluir.setAttribute("aria-pressed", concluido);

  acoes.append(
    btnConcluir,
    criarBotao("Editar", "editar", ex.id, ""),
    criarBotao("Excluir", "excluir", ex.id, "botao-pequeno--perigo")
  );

  cartao.append(nome);

  const descricao = descreverExercicio(ex, true);
  if (descricao) {
    const info = document.createElement("p");
    info.className = "exercicio__info";
    info.textContent = descricao;
    cartao.append(info);
  }

  if (selos.children.length > 0) cartao.append(selos);
  cartao.append(acoes);
  return cartao;
}

function renderizarExercicios() {
  listaExercicios.replaceChildren();

  if (estado.exercicios.length === 0) {
    listaExercicios.innerHTML =
      '<div class="card vazio">' +
      "<p>Nenhum exercício cadastrado.</p>" +
      '<p class="texto-suave">Preencha o formulário acima para adicionar o primeiro.</p>' +
      "</div>";
    return;
  }

  // Grupos conhecidos + qualquer outro que exista nos dados salvos
  const grupos = [...new Set([...GRUPOS, ...estado.exercicios.map((e) => e.grupoMuscular)])];

  grupos.forEach((grupo) => {
    const doGrupo = estado.exercicios
      .filter((e) => e.grupoMuscular === grupo)
      .sort((a, b) => (ORDEM_TIPO[a.tipo] ?? 2) - (ORDEM_TIPO[b.tipo] ?? 2));

    if (doGrupo.length === 0) return;

    const bloco = document.createElement("section");
    bloco.className = "grupo";

    const titulo = document.createElement("h3");
    titulo.className = "grupo__titulo";
    titulo.textContent = grupo;

    const contagem = document.createElement("span");
    contagem.className = "grupo__contagem";
    contagem.textContent = doGrupo.filter(estaConcluido).length + "/" + doGrupo.length;
    titulo.append(contagem);

    bloco.append(titulo);
    doGrupo.forEach((ex) => bloco.append(criarCartao(ex)));
    listaExercicios.append(bloco);
  });
}

// Um único "ouvinte" cuida dos botões Editar e Excluir de todos os cards
listaExercicios.addEventListener("click", (evento) => {
  const botao = evento.target.closest("button[data-acao]");
  if (!botao) return;

  if (botao.dataset.acao === "concluir") alternarConclusao(botao.dataset.id);
  if (botao.dataset.acao === "editar") iniciarEdicao(botao.dataset.id);
  if (botao.dataset.acao === "excluir") excluirExercicio(botao.dataset.id);
});

/* ---------- 4. Histórico ---------- */
const listaHistorico = document.getElementById("lista-historico");
const btnLimparHistorico = document.getElementById("btn-limpar-historico");

function nomeDoDia(iso) {
  const dia = new Date();
  if (iso === paraISO(dia)) return "Hoje";
  dia.setDate(dia.getDate() - 1);
  if (iso === paraISO(dia)) return "Ontem";
  const [ano, mes, d] = iso.split("-");
  return d + "/" + mes + "/" + ano;
}

function criarLinhaHistorico(item) {
  const linha = document.createElement("article");
  linha.className = "card historico__item";

  const textos = document.createElement("div");
  const nome = document.createElement("div");
  nome.className = "historico__nome";
  nome.textContent = item.nome;
  const detalhe = document.createElement("div");
  detalhe.className = "historico__detalhe";
  detalhe.textContent = item.grupoMuscular;
  textos.append(nome, detalhe);

  const hora = document.createElement("span");
  hora.className = "historico__hora";
  hora.textContent = item.hora || "";

  linha.append(textos, hora);
  return linha;
}

function renderizarHistorico() {
  listaHistorico.replaceChildren();
  btnLimparHistorico.hidden = estado.historico.length === 0;

  if (estado.historico.length === 0) {
    listaHistorico.innerHTML =
      '<div class="card vazio">' +
      "<p>Nenhuma atividade registrada ainda.</p>" +
      '<p class="texto-suave">Os exercícios concluídos aparecerão aqui.</p>' +
      "</div>";
    return;
  }

  // Agrupa por dia (o histórico já está do mais novo para o mais antigo)
  const dias = [];
  estado.historico.forEach((item) => {
    let dia = dias.find((d) => d.data === item.data);
    if (!dia) {
      dia = { data: item.data, itens: [] };
      dias.push(dia);
    }
    dia.itens.push(item);
  });

  dias.forEach((dia) => {
    const bloco = document.createElement("section");
    bloco.className = "historico__bloco";

    const titulo = document.createElement("h3");
    titulo.className = "historico__dia";
    titulo.textContent = nomeDoDia(dia.data);

    bloco.append(titulo);
    dia.itens.forEach((item) => bloco.append(criarLinhaHistorico(item)));
    listaHistorico.append(bloco);
  });
}

btnLimparHistorico.addEventListener("click", () => {
  if (!confirm("Apagar todo o histórico de atividades?")) return;
  estado.historico = [];
  salvar();
  renderizarHistorico();
  renderizarDashboard();
});

/* ---------- 5. Calendário semanal ---------- */
const calSemana = document.getElementById("cal-semana");
const calDia = document.getElementById("cal-dia");

// Dia que está aberto na tela Semana (começa em hoje)
let diaSelecionado = new Date().getDay();

// Segunda-feira da semana atual
function inicioDaSemana() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function posicaoDoGrupo(grupo) {
  const i = GRUPOS.indexOf(grupo);
  return i === -1 ? GRUPOS.length : i;
}

function exerciciosDoDia(n) {
  return estado.exercicios
    .filter((e) => Array.isArray(e.diasSemana) && e.diasSemana.includes(n))
    .sort(
      (a, b) =>
        posicaoDoGrupo(a.grupoMuscular) - posicaoDoGrupo(b.grupoMuscular) ||
        (ORDEM_TIPO[a.tipo] ?? 2) - (ORDEM_TIPO[b.tipo] ?? 2)
    );
}

function criarLinhaCalendario(ex, ehHoje) {
  const linha = document.createElement("article");
  linha.className = "card cal__item";

  const textos = document.createElement("div");
  const nome = document.createElement("h4");
  nome.className = "exercicio__nome";
  nome.textContent = ex.nome;
  textos.append(nome);

  const descricao = descreverExercicio(ex, false);
  if (descricao) {
    const info = document.createElement("p");
    info.className = "exercicio__info";
    info.textContent = descricao;
    textos.append(info);
  }

  const selos = document.createElement("div");
  selos.className = "exercicio__selos";
  selos.append(criarSelo(ex.grupoMuscular, "selo--grupo"));
  if (ehHoje && estaConcluido(ex)) selos.append(criarSelo("✓ Feito", "selo--feito"));

  linha.append(textos, selos);
  return linha;
}

function criarBotaoTreinoDoDia(dia) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "botao botao--secundario cal__treino";
  botao.dataset.diaTreino = dia;
  const hoje = new Date().getDay();
  botao.textContent = dia === hoje ? "Iniciar treino de hoje" : "Ver treino deste dia";
  return botao;
}

function renderizarCalendario() {
  calSemana.replaceChildren();
  calDia.replaceChildren();

  const hoje = new Date().getDay();
  const segunda = inicioDaSemana();

  // Faixa com os 7 dias da semana
  DIAS.forEach((dia, i) => {
    const data = new Date(segunda);
    data.setDate(segunda.getDate() + i);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "cal__dia";
    botao.dataset.dia = dia.n;
    if (dia.n === diaSelecionado) botao.classList.add("cal__dia--ativo");
    if (dia.n === hoje) botao.classList.add("cal__dia--hoje");
    if (exerciciosDoDia(dia.n).length > 0) botao.classList.add("cal__dia--com-treino");
    botao.setAttribute("aria-pressed", dia.n === diaSelecionado);

    const nome = document.createElement("span");
    nome.className = "cal__nome";
    nome.textContent = dia.curto;
    const numero = document.createElement("span");
    numero.className = "cal__numero";
    numero.textContent = data.getDate();

    botao.append(nome, numero);
    calSemana.append(botao);
  });

  // Treino do dia escolhido
  const lista = exerciciosDoDia(diaSelecionado);
  const diaInfo = DIAS.find((d) => d.n === diaSelecionado);

  const titulo = document.createElement("h2");
  titulo.className = "cal__titulo";
  titulo.textContent = (diaSelecionado === hoje ? "Hoje · " : "") + diaInfo.longo;
  calDia.append(titulo);

  if (lista.length === 0) {
    const vazio = document.createElement("div");
    vazio.className = "card vazio";
    vazio.innerHTML =
      "<p>Nenhum exercício neste dia.</p>" +
      '<p class="texto-suave">Marque os dias da semana ao cadastrar ou editar um exercício.</p>';
    calDia.append(vazio);
    return;
  }

  const resumo = document.createElement("p");
  resumo.className = "cal__resumo";
  resumo.textContent = [...new Set(lista.map((e) => e.grupoMuscular))].join(" · ");
  calDia.append(resumo);

  calDia.append(criarBotaoTreinoDoDia(diaSelecionado));
  lista.forEach((ex) => calDia.append(criarLinhaCalendario(ex, diaSelecionado === hoje)));
}

calSemana.addEventListener("click", (evento) => {
  const botao = evento.target.closest("button[data-dia]");
  if (!botao) return;
  diaSelecionado = Number(botao.dataset.dia);
  renderizarCalendario();
});

calDia.addEventListener("click", (evento) => {
  const botao = evento.target.closest("button[data-dia-treino]");
  if (!botao) return;
  diaTreinoSelecionado = Number(botao.dataset.diaTreino);
  renderizarTreino(diaTreinoSelecionado);
  mostrarTela("treino");
});

/* ---------- 6. Dashboard (tela Início) ---------- */
const dashData = document.getElementById("dash-data");
const dashConteudo = document.getElementById("dash-conteudo");

// ["Costas"] -> "Costas" | ["Costas", "Bíceps"] -> "Costas e Bíceps" | 3+ -> "A, B e C"
function juntarGrupos(grupos) {
  if (grupos.length <= 1) return grupos.join("");
  return grupos.slice(0, -1).join(", ") + " e " + grupos[grupos.length - 1];
}

function criarLinhaDashboard(ex) {
  const concluido = estaConcluido(ex);

  const linha = document.createElement("div");
  linha.className = "dash__item" + (concluido ? " dash__item--feito" : "");

  const textos = document.createElement("div");
  const nome = document.createElement("h4");
  nome.className = "exercicio__nome";
  nome.textContent = ex.nome;
  textos.append(nome);

  const descricao = descreverExercicio(ex, false);
  if (descricao) {
    const info = document.createElement("p");
    info.className = "exercicio__info";
    info.textContent = descricao;
    textos.append(info);
  }

  const botao = criarBotao(
    concluido ? "✓ Feito" : "Concluir",
    "concluir",
    ex.id,
    concluido ? "botao-pequeno--feito" : "botao-pequeno--concluir"
  );
  botao.setAttribute("aria-pressed", concluido);

  linha.append(textos, botao);
  return linha;
}

function criarCardTreinoHoje() {
  const lista = exerciciosDoDia(new Date().getDay());
  const feitos = lista.filter(estaConcluido).length;

  const card = document.createElement("section");
  card.className = "card dash__card";

  const topo = document.createElement("div");
  topo.className = "dash__topo";
  const titulo = document.createElement("h2");
  titulo.textContent = "Treino de hoje";
  topo.append(titulo);
  if (lista.length > 0) topo.append(criarSelo(feitos + "/" + lista.length, "selo--grupo"));
  card.append(topo);

  // Sem treino hoje: explica e leva para a tela de exercícios
  if (lista.length === 0) {
    const semExercicios = estado.exercicios.length === 0;

    const msg = document.createElement("p");
    msg.className = "texto-suave";
    msg.textContent = semExercicios
      ? "Você ainda não cadastrou exercícios."
      : "Nenhum exercício marcado para hoje.";

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "botao botao--secundario dash__acao";
    botao.dataset.ir = "exercicios";
    botao.textContent = semExercicios ? "Cadastrar exercício" : "Ver exercícios";

    card.append(msg, botao);
    return card;
  }

  // Destaque: o que você vai treinar hoje
  const grupos = [...new Set(lista.map((e) => e.grupoMuscular))];
  const rotuloFoco = document.createElement("p");
  rotuloFoco.className = "dash__foco-rotulo";
  rotuloFoco.textContent = "Hoje é dia de";
  const foco = document.createElement("p");
  foco.className = "dash__foco";
  foco.textContent = juntarGrupos(grupos);
  card.append(rotuloFoco, foco);

  const porcentagem = Math.round((feitos / lista.length) * 100);
  const trilho = document.createElement("div");
  trilho.className = "progresso";
  trilho.setAttribute("role", "progressbar");
  trilho.setAttribute("aria-valuemin", "0");
  trilho.setAttribute("aria-valuemax", "100");
  trilho.setAttribute("aria-valuenow", porcentagem);
  const barra = document.createElement("div");
  barra.className = "progresso__barra";
  barra.style.width = porcentagem + "%";
  trilho.append(barra);
  card.append(trilho);

  // Exercícios agrupados por grupo muscular (a lista já vem ordenada por grupo)
  let grupoAtual = null;
  lista.forEach((ex) => {
    if (ex.grupoMuscular !== grupoAtual) {
      grupoAtual = ex.grupoMuscular;
      const subtitulo = document.createElement("h3");
      subtitulo.className = "dash__grupo";
      subtitulo.textContent = grupoAtual;
      card.append(subtitulo);
    }
    card.append(criarLinhaDashboard(ex));
  });
  return card;
}

function criarEstatistica(numero, rotulo) {
  const card = document.createElement("div");
  card.className = "card dash__stat";
  const n = document.createElement("span");
  n.className = "dash__numero";
  n.textContent = numero;
  const r = document.createElement("span");
  r.className = "dash__rotulo";
  r.textContent = rotulo;
  card.append(n, r);
  return card;
}

// Card "Sua semana": roxo = treinou, borda rosa = planejado
function criarCardSemana() {
  const segunda = inicioDaSemana();
  const hoje = new Date().getDay();
  let treinados = 0;

  const faixa = document.createElement("div");
  faixa.className = "dash__semana";

  DIAS.forEach((dia, i) => {
    const data = new Date(segunda);
    data.setDate(segunda.getDate() + i);
    const iso = paraISO(data);

    const treinou = estado.historico.some((h) => h.data === iso);
    const planejado = exerciciosDoDia(dia.n).length > 0;
    if (treinou) treinados++;

    const chip = document.createElement("div");
    chip.className = "dash__dia";
    if (treinou) chip.classList.add("dash__dia--treinou");
    else if (planejado) chip.classList.add("dash__dia--planejado");
    if (dia.n === hoje) chip.classList.add("dash__dia--hoje");

    const nome = document.createElement("span");
    nome.textContent = dia.curto;
    const marca = document.createElement("span");
    marca.className = "dash__marca";
    marca.textContent = treinou ? "✓" : "";

    chip.append(nome, marca);
    faixa.append(chip);
  });

  const card = document.createElement("section");
  card.className = "card dash__card";

  const topo = document.createElement("div");
  topo.className = "dash__topo";
  const titulo = document.createElement("h2");
  titulo.textContent = "Sua semana";
  topo.append(titulo);

  const legenda = document.createElement("p");
  legenda.className = "texto-suave";
  legenda.textContent = "Roxo: treinou · Borda rosa: treino planejado";

  card.append(topo, faixa, legenda);
  return { card, treinados };
}

function renderizarDashboard() {
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  dashData.textContent = hoje.charAt(0).toUpperCase() + hoje.slice(1);

  const semana = criarCardSemana();

  const estatisticas = document.createElement("div");
  estatisticas.className = "dash__stats";
  estatisticas.append(
    criarEstatistica(estado.exercicios.length, "Exercícios"),
    criarEstatistica(estado.exercicios.filter(estaConcluido).length, "Feitos hoje"),
    criarEstatistica(semana.treinados, "Dias na semana")
  );

  dashConteudo.replaceChildren(criarCardTreinoHoje(), estatisticas, semana.card);
}

// Concluir direto do dashboard e botões que levam para outra tela
dashConteudo.addEventListener("click", (evento) => {
  const concluir = evento.target.closest('button[data-acao="concluir"]');
  if (concluir) {
    alternarConclusao(concluir.dataset.id);
    return;
  }
  const ir = evento.target.closest("button[data-ir]");
  if (ir) {
    if (ir.dataset.ir === "treino") diaTreinoSelecionado = new Date().getDay();
    mostrarTela(ir.dataset.ir);
  }
});

/* ---------- 7. Modo treino e temporizador ---------- */
const treinoConteudo = document.getElementById("treino-conteudo");
const timer = document.getElementById("timer");
const timerRotulo = document.getElementById("timer-rotulo");
const timerTempo = document.getElementById("timer-tempo");
const timerProgresso = document.getElementById("timer-progresso");
const timerMais = document.getElementById("timer-mais");
const timerPular = document.getElementById("timer-pular");

let exercicioTreinoId = null;
let diaTreinoSelecionado = new Date().getDay();
let timerIntervalo = null;
let timerFim = 0;
let timerDuracao = 0;

function formatarTempo(segundos) {
  const minutos = Math.floor(segundos / 60);
  const restos = segundos % 60;
  return String(minutos).padStart(2, "0") + ":" + String(restos).padStart(2, "0");
}

function pararTimer() {
  if (timerIntervalo) clearInterval(timerIntervalo);
  timerIntervalo = null;
  timer.hidden = true;
  timer.classList.remove("timer--fim");
  document.body.classList.remove("com-timer");
}

function atualizarTimer() {
  const restante = Math.max(0, Math.ceil((timerFim - Date.now()) / 1000));
  timerTempo.textContent = formatarTempo(restante);
  const percentual = timerDuracao ? (restante / timerDuracao) * 100 : 0;
  timerProgresso.style.width = percentual + "%";

  if (restante <= 0) {
    if (timerIntervalo) clearInterval(timerIntervalo);
    timerIntervalo = null;
    timer.classList.add("timer--fim");
    timerRotulo.textContent = "Descanso finalizado";
  }
}

function iniciarTimer(segundos) {
  if (timerIntervalo) clearInterval(timerIntervalo);
  timerDuracao = Math.max(1, segundos);
  timerFim = Date.now() + timerDuracao * 1000;
  timer.hidden = false;
  timer.classList.remove("timer--fim");
  document.body.classList.add("com-timer");
  timerRotulo.textContent = "Descanso";
  atualizarTimer();
  timerIntervalo = setInterval(atualizarTimer, 250);
}

timerMais.addEventListener("click", () => {
  if (timer.hidden) return;
  timerFim += 15 * 1000;
  timerDuracao += 15;
  timer.classList.remove("timer--fim");
  timerRotulo.textContent = "Descanso";
  atualizarTimer();
});

timerPular.addEventListener("click", pararTimer);

function criarCardTreino(ex) {
  const ehHoje = diaTreinoSelecionado === new Date().getDay();
  const card = document.createElement("article");
  card.className = "card treino__exercicio";
  card.style.padding = "14px";
  card.style.marginBottom = "10px";

  const topo = document.createElement("div");
  topo.className = "treino__topo";
  const nome = document.createElement("h3");
  nome.textContent = ex.nome;
  const contagem = document.createElement("span");
  contagem.className = "treino__contagem";
  const feitas = seriesFeitas(ex);
  contagem.textContent = feitas + "/" + totalSeries(ex) + " séries";
  topo.append(nome, contagem);

  const resumo = document.createElement("p");
  resumo.className = "treino__resumo";
  resumo.textContent = ex.grupoMuscular + " · " + formatarDescanso(ex.descansoSeg || 60);

  const series = document.createElement("div");
  series.className = "series";
  for (let i = 1; i <= totalSeries(ex); i++) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "serie";
    botao.textContent = i;
    botao.dataset.serie = i;
    botao.dataset.id = ex.id;
    botao.setAttribute("aria-label", "Série " + i);
    botao.disabled = !ehHoje;
    if (i <= feitas) botao.classList.add("serie--feita");
    else if (i === feitas + 1) botao.classList.add("serie--proxima");
    series.append(botao);
  }

  card.append(topo, resumo, series);
  if (ehHoje) {
    const descanso = document.createElement("button");
    descanso.type = "button";
    descanso.className = "botao botao--secundario treino__descanso";
    descanso.dataset.descanso = ex.descansoSeg || 60;
    descanso.textContent = "Iniciar descanso (" + formatarDescanso(ex.descansoSeg || 60) + ")";
    card.append(descanso);
  } else {
    const planejamento = document.createElement("p");
    planejamento.className = "treino__ok texto-suave";
    planejamento.textContent = "Planejamento: marque apenas os dias de hoje para registrar séries.";
    card.append(planejamento);
  }
  if (estaConcluido(ex)) {
    const feito = document.createElement("p");
    feito.className = "treino__ok texto-suave";
    feito.textContent = "Exercício concluído!";
    card.append(feito);
  }
  return card;
}

function renderizarTreino(dia = diaTreinoSelecionado) {
  diaTreinoSelecionado = dia;
  const lista = exerciciosDoDia(dia);
  treinoConteudo.replaceChildren();

  const voltar = document.createElement("button");
  voltar.type = "button";
  voltar.className = "botao botao--secundario treino__voltar";
  voltar.dataset.ir = "dashboard";
  voltar.textContent = "← Voltar";
  treinoConteudo.append(voltar);

  const diaInfo = DIAS.find((item) => item.n === dia);
  const ehHoje = dia === new Date().getDay();
  const tituloDia = document.createElement("p");
  tituloDia.className = "treino__dia";
  tituloDia.textContent = ehHoje ? "Treino de hoje" : "Treino de " + diaInfo.longo;
  treinoConteudo.append(tituloDia);

  if (lista.length === 0) {
    const vazio = document.createElement("div");
    vazio.className = "card vazio";
    vazio.innerHTML =
      "<p>Nenhum exercício programado para hoje.</p>" +
      '<p class="texto-suave">Volte ao início ou cadastre os dias no formulário.</p>';
    treinoConteudo.append(vazio);
    return;
  }

  if (!lista.some((ex) => ex.id === exercicioTreinoId)) {
    exercicioTreinoId = lista.find((ex) => !estaConcluido(ex))?.id || lista[0].id;
  }

  const chips = document.createElement("div");
  chips.className = "chips";
  lista.forEach((ex) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    if (ex.id === exercicioTreinoId) chip.classList.add("chip--ativo");
    chip.dataset.exercicio = ex.id;
    chip.setAttribute("aria-pressed", ex.id === exercicioTreinoId);
    chip.textContent = ex.nome;
    chips.append(chip);
  });
  treinoConteudo.append(chips);

  const ex = lista.find((item) => item.id === exercicioTreinoId);
  if (ex) treinoConteudo.append(criarCardTreino(ex));
}

treinoConteudo.addEventListener("click", (evento) => {
  const voltar = evento.target.closest("button[data-ir]");
  if (voltar) {
    pararTimer();
    mostrarTela(voltar.dataset.ir);
    return;
  }

  const descanso = evento.target.closest("button[data-descanso]");
  if (descanso) {
    iniciarTimer(Number(descanso.dataset.descanso));
    return;
  }

  const chip = evento.target.closest("button[data-exercicio]");
  if (chip) {
    exercicioTreinoId = chip.dataset.exercicio;
    renderizarTreino();
    return;
  }

  const serie = evento.target.closest("button[data-serie]");
  if (!serie) return;

  const ex = estado.exercicios.find((item) => item.id === serie.dataset.id);
  if (!ex) return;
  const clicada = Number(serie.dataset.serie);
  const anterior = seriesFeitas(ex);
  const novoTotal = clicada <= anterior ? clicada - 1 : clicada;
  definirSeriesFeitas(ex.id, novoTotal);

  if (novoTotal > anterior && novoTotal < totalSeries(ex)) {
    iniciarTimer(ex.descansoSeg || 60);
  }
});

/* ---------- 7. Formulário ---------- */
const formulario = document.getElementById("form-exercicio");
const tituloForm = document.getElementById("titulo-form");
const campoNome = document.getElementById("campo-nome");
const campoGrupo = document.getElementById("campo-grupo");
const campoTipo = document.getElementById("campo-tipo");
const campoSeries = document.getElementById("campo-series");
const campoDescanso = document.getElementById("campo-descanso");
const msgErro = document.getElementById("msg-erro");
const btnSalvar = document.getElementById("btn-salvar");
const btnCancelar = document.getElementById("btn-cancelar");

function mostrarErro(texto) {
  msgErro.textContent = texto;
  msgErro.hidden = false;
}

function lerDiasMarcados() {
  return [...formulario.querySelectorAll('input[name="dia"]:checked')].map((i) => Number(i.value));
}

function iniciarEdicao(id) {
  const ex = estado.exercicios.find((e) => e.id === id);
  if (!ex) return;

  idEmEdicao = id;
  campoNome.value = ex.nome;
  campoGrupo.value = ex.grupoMuscular;
  campoTipo.value = ex.tipo || "composto";
  campoSeries.value = ex.series || 3;
  campoDescanso.value = ex.descansoSeg || 60;
  formulario.querySelectorAll('input[name="dia"]').forEach((caixa) => {
    caixa.checked = Array.isArray(ex.diasSemana) && ex.diasSemana.includes(Number(caixa.value));
  });

  tituloForm.textContent = "Editar exercício";
  btnSalvar.textContent = "Salvar alterações";
  btnCancelar.hidden = false;
  msgErro.hidden = true;

  formulario.scrollIntoView({ behavior: "smooth", block: "start" });
  campoNome.focus({ preventScroll: true });
}

function sairDaEdicao() {
  idEmEdicao = null;
  formulario.reset();
  tituloForm.textContent = "Novo exercício";
  btnSalvar.textContent = "Adicionar exercício";
  btnCancelar.hidden = true;
  msgErro.hidden = true;
}

btnCancelar.addEventListener("click", sairDaEdicao);

formulario.addEventListener("submit", (evento) => {
  evento.preventDefault();

  const nome = campoNome.value.trim();

  if (!nome) {
    mostrarErro("Digite o nome do exercício.");
    campoNome.focus();
    return;
  }
  if (!campoGrupo.value) {
    mostrarErro("Escolha uma categoria.");
    campoGrupo.focus();
    return;
  }

  const series = parseInt(campoSeries.value, 10);
  if (!series || series < 1 || series > 20) {
    mostrarErro("Informe de 1 a 20 séries.");
    campoSeries.focus();
    return;
  }

  const dados = {
    nome,
    grupoMuscular: campoGrupo.value,
    tipo: campoTipo.value,
    series,
    descansoSeg: parseInt(campoDescanso.value, 10),
    diasSemana: lerDiasMarcados(),
  };

  if (idEmEdicao) {
    atualizarExercicio(idEmEdicao, dados);
  } else {
    adicionarExercicio(dados);
  }

  sairDaEdicao();
  campoNome.focus();
});

/* ---------- 8. Navegação entre telas ---------- */
const botoesMenu = document.querySelectorAll(".menu__item");
const telas = document.querySelectorAll(".tela");

function mostrarTela(nome) {
  telas.forEach((tela) => {
    tela.hidden = tela.id !== "tela-" + nome;
  });

  botoesMenu.forEach((botao) => {
    const ativo = botao.dataset.tela === nome;
    botao.classList.toggle("ativo", ativo);
    if (ativo) {
      botao.setAttribute("aria-current", "page");
    } else {
      botao.removeAttribute("aria-current");
    }
  });

  // A semana pode ter virado desde a última vez: redesenha ao abrir
  if (nome === "calendario") renderizarCalendario();
  if (nome === "dashboard") renderizarDashboard();
  if (nome === "treino") renderizarTreino();

  window.scrollTo(0, 0);
}

botoesMenu.forEach((botao) => {
  botao.addEventListener("click", () => mostrarTela(botao.dataset.tela));
});

/* ---------- 9. Início do app ---------- */
const btnTema = document.getElementById("btn-tema");
const temaIcone = document.getElementById("tema-icone");

function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]').content =
    tema === "escuro" ? "#17101f" : "#fff8fc";
  if (temaIcone) temaIcone.textContent = tema === "escuro" ? "☀" : "☾";
  if (btnTema) {
    btnTema.setAttribute(
      "aria-label",
      tema === "escuro" ? "Usar tema claro" : "Usar tema escuro"
    );
  }
}

let temaSalvo = null;
try {
  temaSalvo = localStorage.getItem("fitby_tema");
} catch (erro) {
  console.error("FitBy: não foi possível ler o tema salvo.", erro);
}
const temaInicial =
  temaSalvo ||
  (window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro");
aplicarTema(temaInicial);

if (btnTema) {
  btnTema.addEventListener("click", () => {
    const novoTema =
      document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro";
    aplicarTema(novoTema);
    try {
      localStorage.setItem("fitby_tema", novoTema);
    } catch (erro) {
      console.error("FitBy: não foi possível salvar o tema.", erro);
    }
  });
}

carregar();
renderizarExercicios();
renderizarHistorico();
renderizarCalendario();
renderizarTreino();
mostrarTela("dashboard");

/* ---------- 10. PWA: service worker (uso offline) ---------- */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js")
      .catch((erro) => console.error("FitBy: service worker não registrado.", erro));
  });
}