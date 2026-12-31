// Varsayılan içerik. Admin sayfasında "Görevler" ve "Ayarlar" sekmelerinden değiştirilir; değişiklikler Firestore'a yazılır.
const T = (w, t, x, tEn, xEn) => ({ w, t, x, tEn, xEn });
export const CALENDAR = { start: '2027-02-22', end: '2027-06-04' };   // Bahar 2027
// Asistan ekleme listesinde çıkan adlar
export const ASSISTANTS = ['Müge Çevik', 'Batuhan Gürs', 'Cansu Ece Öner', 'Feridun Aydınlı'];
export const DEFAULTS = {
  term: 'Bahar 2027',
  weights: { open: 10, weeks: 60, close: 15, disc: 15 },
  examWeek: 8,   // vize haftası: görev, rapor ve puan yok
  tasks: [
    T(1, 'Tanışma ve ilk rapor', 'Yöneticiniz sizi ekibe tanıtır ve konumunuzu açıklar. Açılış anketini doldurun ve ilk haftalık raporunuzu gönderin.', 'Getting started', 'Your manager introduces you to the team and explains your position. Complete the opening questionnaire and submit your first weekly report.'),
    T(2, 'Toplantılara katılım', 'Yöneticinizle haftalık 20 dakikalık görüşmenizde hangi şirket içi ve şirket dışı toplantılara katılabileceğinizi konuşun.', 'Joining meetings', 'In your weekly 20-minute talk with your manager, ask which internal and external meetings you can join.'),
    T(3, 'Gereklilikleri kontrol edin', 'Dört program gerekliliğinden hangilerini yaptınız, hangileri eksik? Eksikler için bir plan yazın.', 'Check the requirements', 'Which of the four programme requirements have you completed, and which are missing? Write a plan for the missing ones.'),
    T(4, 'İlk sunumunuz', '"İlk 4 haftada neler öğrendim" sunumunu hazırlayın ve dosyasını ekleyin. Gerekliliklerin en az yarısını tamamlamış olmanız beklenir; kısa bir özet yazın.', 'Your first presentation', 'Prepare the presentation "What I learned in my first 4 weeks" and attach it. You are expected to have completed at least half of the requirements; add a short summary.'),
    T(5, 'İş, okul ve yaşam dengesi', 'Vize sınavları yaklaşıyor. İş, okul ve özel yaşamınızı nasıl dengelediğinizi yazın.', 'Work, study and life balance', 'Midterms are approaching. Describe how you balance work, study and personal life.'),
    T(6, 'Minimum gereklilikleri tamamlayın', '2 şirket içi toplantı, 2 şirket dışı toplantı, 2 iş görüşmesi ve 1 sunumu bu haftaya kadar tamamlamaya çalışın.', 'Complete the minimum requirements', 'Aim to have completed 2 internal meetings, 2 external meetings, 2 job interviews and 1 presentation by this week.'),
    T(7, 'Vize haftası planı', 'Gelecek hafta vize haftası. O hafta çalışma planınızı nasıl yapacağınızı ve yöneticinizle nasıl uzlaştığınızı anlatın.', 'Midterm week plan', 'Next week is midterm week. Explain how you will plan your work that week and how you agreed on it with your manager.'),
    T(9, 'Bir öneri geliştirin', 'Misafir, çalışan veya yatırımcı memnuniyetini artıracak bir öneriyi 3 cümleyle tanımlayın. Yapmanın ve yapmamanın maliyetini ve alternatiflerini yazın.', 'Develop a proposal', 'Describe in 3 sentences a proposal that improves guest, employee or investor satisfaction. Add the cost of doing it, the cost of not doing it, and the alternatives.'),
    T(10, 'İletişimi gözlemleyin', 'Katıldığınız bir toplantıda kimin ne dediğini, nasıl uzlaşıldığını ve karar verenin iletişim tonunu değerlendirin.', 'Observe communication', 'For a meeting you attended, assess who said what, how agreement was reached and the tone of the decision maker.'),
    T(11, 'Programı değerlendirin', 'Gölge Yönetici Programı hakkında iyi bulduğunuz ve geliştirilmesini istediğiniz yönleri yazın.', 'Review the programme', 'Write what you like about the Management Shadowing Programme and what you would improve.'),
    T(12, 'Bağımsız çalışma', 'Bu hafta kendi başınıza planlayıp yürüttüğünüz bir işi ve sonucunu anlatın.', 'Working independently', 'Describe a task you planned and carried out on your own this week, and its result.'),
    T(13, 'Kariyer hedefiniz', 'Programdaki deneyiminizin kariyer planınızı nasıl etkilediğini yazın.', 'Your career goal', 'Describe how your experience in the programme has influenced your career plan.'),
    T(14, 'Eksikleri tamamlayın', 'Program gerekliliklerinden eksik kalan varsa yöneticinizle konuşup bu hafta tamamlayın.', 'Close the gaps', 'If any programme requirement is still missing, talk to your manager and complete it this week.'),
    T(15, 'Kapanış', 'Program başından bu yana katettiğiniz yolu özetleyin.', 'Closing', 'Summarise the progress you have made since the start of the programme.')
  ],
  // TASLAK: sunumdaki "Program sonunda" kazanımlarından türetildi, admin değiştirir
  criteria: [
    { t: 'Karar verme', en: 'Decision making' },
    { t: 'İletişim, müzakere ve uzlaşma', en: 'Communication, negotiation and agreement' },
    { t: 'Zaman yönetimi, planlama ve organizasyon', en: 'Time management, planning and organisation' },
    { t: 'Profesyonel iş bilgisi', en: 'Professional knowledge' },
    { t: 'Davranış ve tutum', en: 'Behaviour and attitude' },
    { t: 'Bağımsız iş yapabilme', en: 'Working independently' },
    { t: 'Takım çalışması', en: 'Teamwork' },
    { t: 'Yaratıcı fikir geliştirme ve uygulama', en: 'Developing and applying creative ideas' }
  ],
  periods: [{ t: 'Ara değerlendirme', en: 'Mid-term evaluation' }, { t: 'Dönem sonu değerlendirmesi', en: 'Final evaluation' }],
  closeQs: []
};
// Haftalık rapor soruları (programın Excel rapor formundan)
export const FIELDS = [
  ['days', 'Çalışılan tarihler', 'Dates worked'], ['absent', 'Gidilmeyen günler', 'Days absent'], ['absentWhy', 'Gitmeme sebebi', 'Reason for absence'],
  ['intN', 'Şirket içi toplantı sayısı', 'Number of internal meetings', 'n'], ['int', 'Katıldığınız şirket içi toplantılar', 'Internal meetings you attended'], ['intOp', 'Şirket içi toplantılar hakkında görüşünüz', 'Your opinion of the internal meetings'],
  ['extN', 'Şirket dışı toplantı sayısı', 'Number of external meetings', 'n'], ['ext', 'Katıldığınız şirket dışı toplantılar', 'External meetings you attended'], ['extOp', 'Şirket dışı toplantılar hakkında görüşünüz', 'Your opinion of the external meetings'],
  ['ivN', 'İş görüşmesi sayısı', 'Number of job interviews', 'n'], ['iv', 'Katıldığınız iş görüşmeleri', 'Job interviews you attended'], ['ivOp', 'İş görüşmeleri hakkında yorumunuz (işe alır mıydınız, neden?)', 'Your comments on the interviews (would you hire, and why?)'],
  ['prN', 'Sunum sayısı', 'Number of presentations', 'n'], ['pr', 'Hazırladığınız, yaptığınız, katıldığınız sunumlar ve yorumlarınız', 'Presentations you prepared, gave or attended, and your comments'],
  ['task', 'Bu haftanın görevi için yanıtınız', "Your answer to this week's task"],
  ['funny', 'Bu hafta komik olan', 'Something funny this week'], ['interesting', 'Bu hafta ilginç olan', 'Something interesting this week'],
  ['help', 'Bu hafta yardım ettiğim / yardım aldığım kişi ve konu', 'Who I helped or got help from, and on what'], ['other', 'Diğer yorumlar', 'Other comments']
];
export const OPEN_FIELDS = [
  ['process', 'Sizce gölge yönetici seçim süreci nasıldı (mülakat, iş teklifi, kabul, evrak teslimi vb.)?', 'How was the placement process (interview, job offer, acceptance, document delivery, etc.)?'],
  ['e1', 'Bu programdan 1. beklentiniz', 'Your 1st expectation from this programme'], ['e2', 'Bu programdan 2. beklentiniz', 'Your 2nd expectation from this programme'], ['e3', 'Bu programdan 3. beklentiniz', 'Your 3rd expectation from this programme'],
  ['guest', 'Misafir memnuniyetini artıracak fikriniz', 'Your idea to increase guest satisfaction'],
  ['investor', 'Yatırımcı memnuniyetini artıracak fikriniz (gider azaltan, gelir artıran, itibar veya yetkin insan kaynağı kazandıran)', 'Your idea to increase investor satisfaction (lower cost, higher income, reputation or talent)'],
  ['employee', 'Çalışan memnuniyetini artıracak fikriniz', 'Your idea to increase employee satisfaction'], ['other', 'Diğer yorumlarınız ve önerileriniz', 'Other comments and suggestions']
];
// Rapor puanlama şablonu: Excellent, Good, Satisfactory, Unsatisfactory, Missing
export const LEVELS = [['Mükemmel', 'Excellent'], ['İyi', 'Good'], ['Yeterli', 'Satisfactory'], ['Yetersiz', 'Unsatisfactory'], ['Eksik', 'Missing']];
export const RUBRIC = [
  ['att', 'Özen (sorular dikkatle yanıtlanmış mı)', 'Attentiveness (are the questions answered carefully)', [40, 34, 30, 20, 0]],
  ['pro', 'Profesyonellik (görsel düzen, kolay okunma, dil bilgisi)', 'Professionalism (visually appealing, easy to read, grammar)', [20, 17, 15, 10, 0]],
  ['cre', 'Yaratıcılık', 'Creativity', [20, 17, 15, 10, 0]],
  ['pun', 'Zamanında teslim', 'Punctuality', [20, 17, 15, 10, 0]]
];
