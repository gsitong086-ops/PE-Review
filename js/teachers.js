// 老师课堂重点（严格区分“原话”与“AI 归纳”）
// confidence: direct = 录音金句时刻原话；归纳 = 据智能纪要章节归纳，非老师逐字表述。
window.KB_TEACHERS = [
  // —— 老师原话（金句时刻，direct）——
  {"id":"t-d1","category":"强调重点","chapter":"ch5","confidence":"direct","ts":"07:56–19:37","source":"课堂录音金句时刻",
   "text":"“我们通过改变加载的电压时序，让电荷一步步往后传输，这个就是电荷耦合的过程，所以 CCD 叫做电荷耦合器件。”"},
  {"id":"t-d2","category":"考试提示","chapter":"","confidence":"direct","ts":"53:31","source":"课堂录音金句时刻",
   "text":"“题型有选择、填空、解答、计算还有设计，都简单，上课听过或者课下看一遍书，不带书都能考及格，考七八十分也没问题。”"},
  {"id":"t-d3","category":"补充知识","chapter":"ch7","confidence":"direct","ts":"42:43","source":"课堂录音金句时刻",
   "text":"“掺铒光纤放大器是诺奖级的成果，但是一直没有评审。”"},

  // —— AI 归纳（来自智能纪要章节，非原话）——
  {"id":"t-n1","category":"考试提示","chapter":"","confidence":"归纳","ts":"53:31","source":"智能纪要·复习安排",
   "text":"考试题型为选择、填空、解答、计算、设计五类；复习以课程 PPT 为主、通读教材即可，整体难度较低。"},
  {"id":"t-n2","category":"强调重点","chapter":"ch5","confidence":"归纳","ts":"41:08","source":"智能纪要·章节归纳",
   "text":"第五章核心内容是 CCD；CMOS、红外焦平面、OTF 等为拓展了解内容。"},
  {"id":"t-n3","category":"强调重点","chapter":"ch4","confidence":"归纳","ts":"02:08","source":"智能纪要·章节归纳",
   "text":"探测器须先分清光子效应与光热效应两类物理效应及其区别、特点与对应探测器；光子效应再分光电导、光生伏特。"},
  {"id":"t-n4","category":"强调重点","chapter":"ch4","confidence":"归纳","ts":"02:59","source":"智能纪要·章节归纳",
   "text":"PIN 光电二极管用于提升频率响应；APD 雪崩增益强，用于弱光探测；光电三极管以光电流作为基极输入。"},
  {"id":"t-n5","category":"强调重点","chapter":"ch5","confidence":"归纳","ts":"08:56","source":"智能纪要·章节归纳",
   "text":"CCD 以电荷为信号，基本功能是电荷的存储与转移；完整过程为产生、存储、传输、检测。"},
  {"id":"t-n6","category":"强调重点","chapter":"ch5","confidence":"归纳","ts":"10:40","source":"智能纪要·章节归纳",
   "text":"CCD 结构由输入部分、MOS 电容器阵列、输出部分组成；输入分电注入、光注入；光注入用于成像。"},
  {"id":"t-n7","category":"强调重点","chapter":"ch5","confidence":"归纳","ts":"30:33","source":"智能纪要·章节归纳",
   "text":"CCD 性能参数：转移效率、响应不均匀度、暗电流、光谱响应、动态范围、线性度、分辨率、灵敏度等。"},
  {"id":"t-n8","category":"对比辨析","chapter":"ch5","confidence":"归纳","ts":"40:08","source":"智能纪要·章节归纳",
   "text":"CCD 成本与功耗较高，CMOS 功耗更低，二者各有优缺点（课件口径）。"},
  {"id":"t-n9","category":"强调重点","chapter":"ch2","confidence":"归纳","ts":"00:00","source":"智能纪要·章节归纳",
   "text":"光在电光、声光、磁光晶体中传播分别对应电光、声光、旋光效应；光纤传输是应用支撑重点。"},
  {"id":"t-n10","category":"强调重点","chapter":"ch3","confidence":"归纳","ts":"01:04","source":"智能纪要·章节归纳",
   "text":"三类调制器需掌握原理、结构与调制对象；实际应用以光强调制为主。"},
  {"id":"t-n11","category":"强调重点","chapter":"ch7","confidence":"归纳","ts":"46:03","source":"智能纪要·章节归纳",
   "text":"激光雷达收发两端技术成熟，性能关键在信息处理算法。"},
  {"id":"t-n12","category":"了解","chapter":"ch7","confidence":"归纳","ts":"48:44","source":"智能纪要·章节归纳",
   "text":"太赫兹频率约 10¹² Hz，介于光波与微波之间，光子能量小，可用于安检；X 光光子能量更大。"},
  {"id":"t-n13","category":"补充知识","chapter":"ch5","confidence":"归纳","ts":"06:38","source":"智能纪要·章节归纳",
   "text":"固体摄像器件分 CCD、CID（电荷注入）、CMOS 三类；CCD 成果获诺贝尔奖，高锟为“光纤之父”，属拓展背景。"},
  {"id":"t-n14","category":"复习建议","chapter":"","confidence":"归纳","ts":"52:41","source":"智能纪要·章节归纳",
   "text":"按“光源 → 光传播 → 光调制 → 光探测（含成像）”主线梳理；探测部分分强度探测与 CCD 图像探测两条线。"},
  {"id":"t-n15","category":"易错点","chapter":"ch4","confidence":"归纳","ts":"02:59","source":"智能纪要·章节归纳",
   "text":"勿混淆光电导（光敏电阻）与光生伏特（光电池/光电二极管）；勿把 PIN 当成有内增益的器件。"}
];
