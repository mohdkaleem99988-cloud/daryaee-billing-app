const $ = id => document.getElementById(id);

const units = ["MTR","FIT","NO","PCS","SET","KG","BOX","ROLL"];
let currentBillId = null;
let pdfLibraryPromise = null;

const DEFAULT_SETTINGS = {
  businessName: "DARYAEE ENTERPRISES",
  tagline: "ELECTRICAL CONTRACTOR",
  primaryPhone: "8795322256",
  secondaryPhone: "9696566701",
  email: "mohdkaleem99988@gmail.com",
  gstMode: "OFF",
  gstRate: "18"
};

function getSettings(){
  try{
    return {
      ...DEFAULT_SETTINGS,
      ...JSON.parse(localStorage.getItem("daryaeeSettings")||"{}")
    };
  }catch{
    return {...DEFAULT_SETTINGS};
  }
}

function saveSettingsData(settings){
  localStorage.setItem("daryaeeSettings",JSON.stringify(settings));
}

function today(){
  const d = new Date();
  const local = new Date(d.getTime()-d.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,10);
}

function makeBillNo(){
  return "DE-" + today() + "-" + String(Date.now()).slice(-4);
}

function money(n){
  return "₹" + Number(n||0).toLocaleString("en-IN",{
    minimumFractionDigits:2,
    maximumFractionDigits:2
  });
}

function escapeHtml(s){
  return String(s??"").replace(/[&<>"']/g,c=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}

/* BUSINESS SETTINGS */

function updateBusinessDisplay(){
  const s=getSettings();

  $("brandName").textContent=s.businessName;
  $("brandTagline").textContent=s.tagline;
  $("primaryPhoneDisplay").textContent=s.primaryPhone;
  $("secondaryPhoneDisplay").textContent=s.secondaryPhone;
  $("businessEmailDisplay").textContent=s.email;
  $("footerBusinessName").textContent=s.businessName;

  const emailLink=document.querySelector(".footer a");
  if(emailLink){
    emailLink.textContent=s.email;
    emailLink.href="mailto:"+s.email;
  }
}

function fillSettingsForm(){
  const s=getSettings();

  $("businessNameSetting").value=s.businessName;
  $("businessTaglineSetting").value=s.tagline;
  $("primaryPhoneSetting").value=s.primaryPhone;
  $("secondaryPhoneSetting").value=s.secondaryPhone;
  $("businessEmailSetting").value=s.email;
  $("defaultGstModeSetting").value=s.gstMode;
  $("defaultGstRateSetting").value=s.gstRate;
}

function openSettings(){
  fillSettingsForm();
  $("settingsPanel").hidden=false;
  $("settingsPanel").scrollIntoView({behavior:"smooth",block:"start"});
}

function closeSettings(){
  $("settingsPanel").hidden=true;
}

function saveSettings(){
  const settings={
    ...getSettings(),
    businessName:$("businessNameSetting").value.trim()||DEFAULT_SETTINGS.businessName,
    tagline:$("businessTaglineSetting").value.trim()||DEFAULT_SETTINGS.tagline,
    primaryPhone:$("primaryPhoneSetting").value.trim(),
    secondaryPhone:$("secondaryPhoneSetting").value.trim(),
    email:$("businessEmailSetting").value.trim(),
    gstMode:$("defaultGstModeSetting").value,
    gstRate:$("defaultGstRateSetting").value
  };

  saveSettingsData(settings);
  updateBusinessDisplay();

  $("status").textContent="Business settings successfully saved.";
  fillMasterSettings();
  closeSettings();
}

function fillMasterSettings(){
  const s=getSettings();
  $("billGstMaster").checked=s.billGstMaster!==false;
  $("billLabourMaster").checked=s.billLabourMaster!==false;
  $("billChargesMaster").checked=s.billChargesMaster!==false;
  $("billTermsMaster").checked=s.billTermsMaster!==false;
  $("billUnitMaster").checked=s.billUnitMaster!==false;
  applyMasterSettings();
}
function applyMasterSettings(){
  $("gstMode").closest(".summary-row").hidden=!$("billGstMaster").checked;
  $("gstRate").closest(".summary-row").hidden=!$("billGstMaster").checked;
  $("gstAmount").closest(".summary-row").hidden=!$("billGstMaster").checked;
  $("labourToggle").closest("label").hidden=!$("billLabourMaster").checked;
  $("chargesToggle").closest("label").hidden=!$("billChargesMaster").checked;
  $("termsToggle").closest("label").hidden=!$("billTermsMaster").checked;
  $("labourDetailsWrap").hidden=!$("billLabourMaster").checked||!$("labourToggle").checked;
  $("otherChargesWrap").hidden=!$("billChargesMaster").checked||!$("chargesToggle").checked;
  $("paymentTermsWrap").hidden=!$("billTermsMaster").checked||!$("termsToggle").checked;
  document.querySelectorAll("#itemsBody .unit").forEach(e=>e.disabled=!$("billUnitMaster").checked);
}
function saveBillMasterSettings(){
  const s=getSettings();
  s.billGstMaster=$("billGstMaster").checked;
  s.billLabourMaster=$("billLabourMaster").checked;
  s.billChargesMaster=$("billChargesMaster").checked;
  s.billTermsMaster=$("billTermsMaster").checked;
  s.billUnitMaster=$("billUnitMaster").checked;
  saveSettingsData(s);
  applyMasterSettings();
  calculate();
  $("status").textContent="Billing Master Settings saved. Saved bills are unchanged.";
}
/* ITEM ROWS */

function addLabourRow(item={}){
  const tr=document.createElement("tr");
  tr.innerHTML=`<td><input class="labour-desc" placeholder="e.g. Wiring Labour" value="${escapeHtml(item.description||"")}"></td><td><input class="labour-qty" type="number" min="0" step="any" value="${item.qty??1}"></td><td><input class="labour-rate" type="number" min="0" step="any" value="${item.rate??0}"></td><td class="labour-amount">${money((Number(item.qty)||0)*(Number(item.rate)||0))}</td><td><button type="button" class="remove">×</button></td>`;
  $("labourItemsBody").appendChild(tr);
  tr.querySelectorAll(".labour-qty,.labour-rate,.labour-desc").forEach(e=>e.addEventListener("input",calculate));
  tr.querySelector(".remove").addEventListener("click",()=>{tr.remove();calculate()});calculate();
}
function labourRows(){return [...$("labourItemsBody").children].map(tr=>({description:tr.querySelector(".labour-desc").value.trim(),qty:Number(tr.querySelector(".labour-qty").value)||0,rate:Number(tr.querySelector(".labour-rate").value)||0}));}

function addRow(item={}){
  const tr=document.createElement("tr");
  const idx=$("itemsBody").children.length+1;

  const unitOptions=units.map(u=>
    `<option value="${u}" ${item.unit===u?"selected":""}>${u}</option>`
  ).join("");

  const custom=item.unit&&!units.includes(item.unit);

  tr.innerHTML=`
    <td class="serial">${idx}</td>
    <td><input class="material" placeholder="Material name" value="${escapeHtml(item.name||"")}"></td>
    <td><input class="qty" type="number" min="0" step="any" placeholder="0" value="${item.qty??""}"></td>
    <td>
      <select class="unit">
        ${unitOptions}
        <option value="CUSTOM" ${custom?"selected":""}>Other / Type</option>
      </select>
      <input class="custom-unit" placeholder="Type unit"
        value="${custom?escapeHtml(item.unit):""}"
        style="display:${custom?"block":"none"};margin-top:5px">
    </td>
    <td><input class="rate" type="number" min="0" step="any" placeholder="0" value="${item.rate??""}"></td>
    <td class="amount">${money((Number(item.qty)||0)*(Number(item.rate)||0))}</td>
    <td class="no-print"><button class="remove" type="button">×</button></td>
  `;

  $("itemsBody").appendChild(tr);
  const masterSettings=getSettings();
  if(masterSettings.billUnitMaster===false)tr.querySelector(".unit").disabled=true;

  tr.querySelectorAll(".qty,.rate").forEach(el=>
    el.addEventListener("input",calculate)
  );

  tr.querySelector(".unit").addEventListener("change",e=>{
    const input=tr.querySelector(".custom-unit");
    input.style.display=e.target.value==="CUSTOM"?"block":"none";
    if(e.target.value!=="CUSTOM")input.value="";
  });

  tr.querySelector(".remove").addEventListener("click",()=>{
    tr.remove();
    renumber();
    calculate();
  });

  calculate();
}

function renumber(){
  [...$("itemsBody").children].forEach((tr,i)=>{
    tr.querySelector(".serial").textContent=i+1;
  });
}

function rows(){
  return [...$("itemsBody").children].map(tr=>({
    name:tr.querySelector(".material").value.trim(),
    qty:Number(tr.querySelector(".qty").value)||0,
    unit:tr.querySelector(".unit").value==="CUSTOM"
      ?tr.querySelector(".custom-unit").value.trim()
      :tr.querySelector(".unit").value,
    rate:Number(tr.querySelector(".rate").value)||0
  }));
}

/* BILL CALCULATION */

function getBillCalculation(subtotal){
  const gstMode=$("gstMode").value;
  const gstRateValue=$("gstRate").value;
  const customGst=Number($("customGst").value)||0;
  const gstRate=gstRateValue==="CUSTOM"?customGst:Number(gstRateValue);
  const gstAmount=gstMode==="ON"&&getSettings().billGstMaster!==false?subtotal*gstRate/100:0;
  const otherCharges=$("chargesToggle").checked&&getSettings().billChargesMaster!==false
    ?Math.max(0,Number($("otherCharges").value)||0)
    :0;
  const labourTotal=$("labourToggle").checked&&getSettings().billLabourMaster!==false?labourRows().reduce((sum,x)=>sum+x.qty*x.rate,0):0;
  const total=subtotal+gstAmount+otherCharges+labourTotal;
  const advancePaid=Math.max(0,Number($("advancePaid").value)||0);

  return{
    gstMode,gstRate,customGst,gstAmount,otherCharges,labourTotal,total,advancePaid,
    balanceDue:total-advancePaid
  };
}

function calculate(){
  let subtotal=0;

  [...$("itemsBody").children].forEach(tr=>{
    const amount=(Number(tr.querySelector(".qty").value)||0)*
      (Number(tr.querySelector(".rate").value)||0);

    tr.querySelector(".amount").textContent=money(amount);
    subtotal+=amount;
  });

  const bill=getBillCalculation(subtotal);
  $("labourTotalAmount").textContent=money(bill.labourTotal||0);

  $("subTotal").textContent=money(subtotal);
  $("gstAmount").textContent=money(bill.gstAmount);
  $("otherChargesAmount").textContent=money(bill.otherCharges);
  $("grandTotal").textContent=money(bill.total);
  $("balanceDue").textContent=money(bill.balanceDue);

  $("customGstWrap").style.display=
    $("gstRate").value==="CUSTOM"?"block":"none";
}

function collect(){
  const items=rows();
  const subtotal=items.reduce((s,x)=>s+x.qty*x.rate,0);

  return{
    id:currentBillId||String(Date.now()),
    billNo:$("billNo").value,
    billDate:$("billDate").value,
    customerName:$("customerName").value.trim(),
    customerPhone:$("customerPhone").value.trim(),
    customerAddress:$("customerAddress").value.trim(),
    labourEnabled:$("labourToggle").checked,
    labourDetails:"",
    labourItems:labourRows(),
    labourTotal:getBillCalculation(subtotal).labourTotal,
    chargesEnabled:$("chargesToggle").checked,
    otherCharges:$("chargesToggle").checked
      ?Math.max(0,Number($("otherCharges").value)||0)
      :0,
    termsEnabled:$("termsToggle").checked,
    paymentTerms:$("paymentTerms").value.trim(),
    items,subtotal,
    ...getBillCalculation(subtotal),
    savedAt:new Date().toISOString()
  };
}

/* LOCAL BILL STORAGE */

function getHistory(){
  try{
    return JSON.parse(localStorage.getItem("daryaeeBills")||"[]");
  }catch{
    return [];
  }
}

function save(){
  const b=collect();

  if(!b.customerName){
    $("status").textContent="Please enter customer name.";
    return null;
  }

  const list=getHistory();
  const i=list.findIndex(x=>x.id===b.id);

  if(i>=0)list[i]=b;
  else list.unshift(b);

  localStorage.setItem("daryaeeBills",JSON.stringify(list));
  currentBillId=b.id;

  $("status").textContent="Bill saved on this mobile.";
  renderHistory();

  return b;
}

function renderHistory(){
  const list=getHistory();

  $("history").innerHTML=list.length?list.map(b=>`
    <div class="history-item">
      <div>
        <b>${escapeHtml(b.billNo)}</b> · ${escapeHtml(b.customerName)}
        <small>${escapeHtml(b.billDate||"")} · ${money(b.total)}</small>
      </div>
      <button type="button" data-id="${escapeHtml(b.id)}">Open</button>
    </div>
  `).join(""):"No saved bills yet.";

  $("history").querySelectorAll("button").forEach(btn=>{
    btn.addEventListener("click",()=>loadBill(btn.dataset.id));
  });
}

function loadBill(id){
  const b=getHistory().find(x=>x.id===id);
  if(!b)return;

  currentBillId=b.id;

  $("billNo").value=b.billNo;
  $("billDate").value=b.billDate;
  $("customerName").value=b.customerName;
  $("customerPhone").value=b.customerPhone;
  $("customerAddress").value=b.customerAddress;
  $("labourToggle").checked=Boolean(b.labourEnabled??b.labourDetails);
  $("labourItemsBody").innerHTML="";
  (b.labourItems||(b.labourDetails?[{description:b.labourDetails,qty:1,rate:0}]:[])).forEach(addLabourRow);
  $("chargesToggle").checked=Boolean(b.chargesEnabled??(Number(b.otherCharges)>0));
  $("otherCharges").value=Number(b.otherCharges)||0;
  $("termsToggle").checked=Boolean(b.termsEnabled??b.paymentTerms);
  $("paymentTerms").value=b.paymentTerms||"";
  updateOptionalVisibility();

  $("gstMode").value=b.gstMode||"OFF";
  $("gstRate").value=b.gstRate
    ?([5,12,18,28].includes(Number(b.gstRate))?String(b.gstRate):"CUSTOM")
    :"18";

  $("customGst").value=b.customGst||0;
  $("advancePaid").value=b.advancePaid||0;

  $("itemsBody").innerHTML="";
  (b.items||[]).forEach(addRow);
  if(!b.items?.length)addRow();

  calculate();
  $("status").textContent="Saved bill opened.";
  $("billNo").closest(".panel").scrollIntoView({behavior:"smooth",block:"start"});
}

/* PDF LIBRARY WITH BACKUP SOURCE */

function loadJsPDF(){
  if(window.jspdf)return Promise.resolve(window.jspdf);
  if(pdfLibraryPromise)return pdfLibraryPromise;

  const sources=[
    "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js",
    "https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js"
  ];

  pdfLibraryPromise=(async()=>{
    for(const src of sources){
      try{
        await new Promise((resolve,reject)=>{
          const script=document.createElement("script");
          script.src=src;
          script.onload=resolve;
          script.onerror=()=>{
            script.remove();
            reject(new Error("Library load failed"));
          };
          document.head.appendChild(script);
        });

        if(window.jspdf)return window.jspdf;
      }catch(error){
        console.warn("PDF source failed:",src);
      }
    }

    pdfLibraryPromise=null;
    throw new Error("PDF library load nahi hui");
  })();

  return pdfLibraryPromise;
}

/* PDF GENERATION */

function createBillPDF(b){
  const doc=new window.jspdf.jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
  const settings=getSettings();
  const pageW=210,pageH=297,left=14,right=196,width=182;
  const colors={grey:[214,211,209],maroon:[122,48,56],gold:[212,175,55],pale:[251,245,183],navy:[8,43,76],ink:[52,54,56],white:[255,255,255]};
  let y=14;

  function pageBackground(){
    doc.setFillColor(...colors.grey);
    doc.rect(0,0,pageW,pageH,"F");
  }
  function addPage(){
    doc.addPage();
    pageBackground();
    y=16;
  }
  function ensureSpace(height){
    if(y+height>276)addPage();
  }
  function text(value,x,yy,opts={}){
    doc.text(String(value??"-"),x,yy,opts);
  }
  function wrapped(value,maxWidth,fontSize=10){
    doc.setFontSize(fontSize);
    return doc.splitTextToSize(String(value??"-"),maxWidth);
  }
  function sectionHeading(label){
    ensureSpace(16);
    doc.setFillColor(...colors.navy);
    doc.setDrawColor(...colors.gold);
    doc.setLineWidth(.35);
    doc.roundedRect(left,y,width,10,1.5,1.5,"FD");
    doc.setTextColor(...colors.pale);
    doc.setFont("helvetica","bold");
    doc.setFontSize(11);
    text(label,left+4,y+6.7);
    y+=15;
  }
  function tableHeader(labels,widths){
    doc.setFillColor(...colors.navy);
    doc.setDrawColor(...colors.gold);
    doc.setLineWidth(.25);
    let x=left;
    labels.forEach((label,i)=>{
      doc.rect(x,y,widths[i],9,"FD");
      doc.setTextColor(...colors.pale);
      doc.setFont("helvetica","bold");
      doc.setFontSize(8);
      text(label,x+widths[i]/2,y+5.9,{align:"center"});
      x+=widths[i];
    });
    y+=9;
  }
  function drawTableRow(values,widths,alignments=[]){
    const cellLines=values.map((value,i)=>wrapped(value,widths[i]-3,8));
    const rowH=Math.max(9,...cellLines.map(lines=>lines.length*4+4));
    if(y+rowH>276){
      addPage();
      tableHeader(["Sr","Material / Description","Qty","Unit","Rate","Amount"],[12,65,18,20,30,37]);
    }
    let x=left;
    values.forEach((value,i)=>{
      doc.setDrawColor(...colors.gold);
      doc.setLineWidth(.2);
      doc.setFillColor(...colors.white);
      doc.rect(x,y,widths[i],rowH,"FD");
      doc.setTextColor(...colors.ink);
      doc.setFont("helvetica","normal");
      doc.setFontSize(8);
      const lines=cellLines[i];
      const align=alignments[i]||"left";
      const tx=align==="right"?x+widths[i]-2:align==="center"?x+widths[i]/2:x+2;
      doc.text(lines,tx,y+4.5,{align});
      x+=widths[i];
    });
    y+=rowH;
  }
  function labelValue(label,value){
    const line=label+": "+String(value??"-");
    const lines=wrapped(line,width,9);
    ensureSpace(lines.length*4.5+2);
    doc.setTextColor(...colors.ink);
    doc.setFont("helvetica","normal");
    doc.setFontSize(9);
    doc.text(lines,left,y);
    y+=lines.length*4.5+1.5;
  }
  function amountLine(label,value,bold=false){
    ensureSpace(7);
    doc.setTextColor(...colors.ink);
    doc.setFont("helvetica",bold?"bold":"normal");
    doc.setFontSize(9.5);
    text(label+": "+value,right,y,{align:"right"});
    y+=6;
  }

  // Quotation-matched page and company header.
  pageBackground();
  doc.setFillColor(...colors.maroon);
  doc.rect(left,y,width,40,"F");
  doc.setDrawColor(...colors.gold);
  doc.setLineWidth(1.1);
  doc.line(left,y+40,right,y+40);

  const logo=document.querySelector(".brand-logo");
  if(logo&&logo.complete&&logo.naturalWidth){
    try{
      const canvas=document.createElement("canvas");
      canvas.width=logo.naturalWidth;
      canvas.height=logo.naturalHeight;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(logo,0,0);
      doc.addImage(canvas.toDataURL("image/png"),"PNG",left+4,y+4,27,27);
    }catch(error){
      console.warn("Bill PDF logo could not be embedded:",error);
    }
  }

  const headerX=left+36;
  doc.setTextColor(...colors.gold);
  doc.setFont("helvetica","bold");
  doc.setFontSize(18);
  text(settings.businessName,headerX,y+12);
  doc.setTextColor(...colors.pale);
  doc.setFont("helvetica","bold");
  doc.setFontSize(9.5);
  text(settings.tagline||"Electrical Contractor",headerX,y+19);
  doc.setFont("helvetica","normal");
  doc.setFontSize(8.5);
  text("Primary: "+settings.primaryPhone+"  |  Secondary: "+settings.secondaryPhone,headerX,y+26);
  text(settings.email,headerX,y+32);
  y+=49;

  sectionHeading("BILL "+(b.billNo||""));
  labelValue("Date",b.billDate);
  labelValue("Customer",b.customerName);
  labelValue("Mobile",b.customerPhone||"-");
  labelValue("Address",b.customerAddress||"-");
  y+=3;

  sectionHeading("ITEMS & SERVICES");
  const colWidths=[12,65,18,20,30,37];
  tableHeader(["Sr","Material / Description","Qty","Unit","Rate","Amount"],colWidths);
  (b.items||[]).forEach((item,index)=>{
    drawTableRow([
      String(index+1),
      item.name||"-",
      String(item.qty??0),
      item.unit||"-",
      "₹"+Number(item.rate||0).toFixed(2),
      "₹"+(Number(item.qty||0)*Number(item.rate||0)).toFixed(2)
    ],colWidths,["center","left","center","center","right","right"]);
  });

  const subtotal=Number(b.subtotal||0);
  const gstAmount=Number(b.gstAmount||0);
  const total=Number(b.total||0);
  const advance=Number(b.advancePaid||0);
  const balance=Number(b.balanceDue??(total-advance));
  y+=8;
  ensureSpace(43);
  amountLine("Subtotal","₹"+subtotal.toFixed(2));
  amountLine("GST ("+(b.gstMode==="ON"?b.gstRate+"%":"OFF")+")","₹"+gstAmount.toFixed(2));
  amountLine("Labour Total","₹"+Number(b.labourTotal||0).toFixed(2));
  amountLine("Other Charges","₹"+Number(b.otherCharges||0).toFixed(2));

  ensureSpace(14);
  doc.setFillColor(...colors.navy);
  doc.setDrawColor(...colors.gold);
  doc.roundedRect(75,y-1,121,11,1.5,1.5,"FD");
  doc.setTextColor(...colors.pale);
  doc.setFont("helvetica","bold");
  doc.setFontSize(11);
  text("GRAND TOTAL: ₹"+total.toFixed(2),192,y+6.3,{align:"right"});
  y+=16;
  amountLine("Advance Paid","₹"+advance.toFixed(2));
  amountLine("Balance Due","₹"+balance.toFixed(2),true);

  if(b.labourEnabled&&(b.labourItems||[]).length){
    y+=5;
    sectionHeading("LABOUR DETAILS");
    const labourWidths=[82,25,35,40];
    tableHeader(["Description","Qty","Rate","Amount"],labourWidths);
    (b.labourItems||[]).forEach(item=>{
      drawTableRow([
        item.description||"Labour",
        String(item.qty??0),
        "₹"+Number(item.rate||0).toFixed(2),
        "₹"+(Number(item.qty||0)*Number(item.rate||0)).toFixed(2)
      ],labourWidths,["left","center","right","right"]);
    });
  }

  if(b.termsEnabled&&b.paymentTerms){
    y+=5;
    sectionHeading("PAYMENT TERMS");
    const lines=wrapped(b.paymentTerms,width,9);
    ensureSpace(lines.length*4.5+4);
    doc.setTextColor(...colors.ink);
    doc.setFont("helvetica","normal");
    doc.setFontSize(9);
    doc.text(lines,left,y);
    y+=lines.length*4.5+4;
  }

  // Same maroon / gold / pale-gold Thank You panel as Quotation.
  const footerHeight=31;
  if(y+footerHeight+8>pageH-14)addPage();
  y+=8;
  doc.setFillColor(...colors.maroon);
  doc.rect(left,y,width,footerHeight,"F");
  doc.setDrawColor(...colors.gold);
  doc.setLineWidth(1);
  doc.line(left,y,right,y);
  doc.setTextColor(...colors.gold);
  doc.setFont("helvetica","bold");
  doc.setFontSize(9);
  text("THANK YOU FOR CHOOSING DARYAEE ENTERPRISES",105,y+8,{align:"center"});
  doc.setTextColor(...colors.pale);
  doc.setFont("helvetica","normal");
  doc.setFontSize(8);
  text("Your Trust Inspires Us to Deliver Excellence.",105,y+14,{align:"center"});
  text("Together, We Power a Better Tomorrow.",105,y+19,{align:"center"});
  doc.setFont("helvetica","italic");
  text("Powering Your Life...",105,y+24,{align:"center"});
  doc.setFont("helvetica","normal");
  text("Electrical Contractor · "+settings.primaryPhone+" | "+settings.secondaryPhone,105,y+29,{align:"center"});

  return doc;
}
/* WHATSAPP SHARE */

function share(){
  const b=save();
  if(!b)return;

  if(!window.jspdf){
    $("status").textContent=
      "PDF library load ho rahi hai. Thodi der baad Share dobara dabayein.";

    loadJsPDF().then(()=>{
      $("status").textContent=
        "PDF ready hai. Ab Share on WhatsApp dobara dabayein.";
    }).catch(()=>{
      $("status").textContent="PDF library load nahi hui. Internet check karein.";
    });

    return;
  }

  try{
    const doc=createBillPDF(b);
    const blob=doc.output("blob");
    const fileName=(b.billNo||"DARYAEE-Bill")+".pdf";
    const file=new File([blob],fileName,{type:"application/pdf"});

    if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
      $("status").textContent="Share menu khul raha hai. WhatsApp chunein.";

      navigator.share({
        files:[file],
        title:"DARYAEE ENTERPRISES Bill",
        text:"Please find attached bill PDF."
      }).then(()=>{
        $("status").textContent="PDF share ho gayi.";
      }).catch(error=>{
        if(error.name==="AbortError"){
          $("status").textContent="Sharing cancel kar di gayi.";
        }else{
          console.error(error);
          doc.save(fileName);
          $("status").textContent=
            "PDF download ho gayi. WhatsApp mein Document se attach karein.";
        }
      });
    }else{
      // Android/browser does not support sharing files: save the PDF and open WhatsApp.
      doc.save(fileName);
      $("status").textContent=
        "PDF download ho gayi. WhatsApp khol raha hai; chat mein Document se PDF attach karein.";
      window.location.href="https://wa.me/?text="+encodeURIComponent(
        "DARYAEE ENTERPRISES bill PDF downloaded. Please find the attached bill."
      );
    }
  }catch(error){
    console.error(error);
    $("status").textContent=
      "PDF share nahi ho payi. Save PDF button se PDF download karein.";
  }
}

/* NEW BILL */

function newBill(){
  const settings=getSettings();

  currentBillId=null;

  $("billNo").value=makeBillNo();
  $("billDate").value=today();
  $("customerName").value="";
  $("customerPhone").value="";
  $("customerAddress").value="";
  $("labourToggle").checked=false;
  $("labourItemsBody").innerHTML="";
  addLabourRow();
  $("chargesToggle").checked=false;
  $("otherCharges").value="0";
  $("termsToggle").checked=false;
  $("paymentTerms").value="";
  updateOptionalVisibility();

  $("gstMode").value=settings.gstMode;
  $("gstRate").value=settings.gstRate;
  $("customGst").value="0";
  $("advancePaid").value="0";

  $("itemsBody").innerHTML="";
  addRow();
  addRow();

  calculate();
  $("status").textContent="New bill ready.";
}

/* BUTTON EVENTS */

$("settingsBtn").addEventListener("click",openSettings);
$("saveBillMaster").addEventListener("click",saveBillMasterSettings);
$("closeSettings").addEventListener("click",closeSettings);
$("saveSettings").addEventListener("click",saveSettings);

$("gstMode").addEventListener("change",calculate);
$("gstRate").addEventListener("change",calculate);
$("customGst").addEventListener("input",calculate);
$("advancePaid").addEventListener("input",calculate);
$("otherCharges").addEventListener("input",calculate);

function updateOptionalVisibility(){
  $("labourDetailsWrap").hidden=!$("billLabourMaster").checked||!$("labourToggle").checked;
  $("otherChargesWrap").hidden=!$("billChargesMaster").checked||!$("chargesToggle").checked;
  $("paymentTermsWrap").hidden=!$("billTermsMaster").checked||!$("termsToggle").checked;
}
["labourToggle","chargesToggle","termsToggle"].forEach(id=>{
  $(id).addEventListener("change",()=>{
    updateOptionalVisibility();
    calculate();
  });
});

$("addRow").addEventListener("click",()=>addRow());
$("addLabourRow").addEventListener("click",()=>addLabourRow());
$("saveBill").addEventListener("click",save);

$("printBill").addEventListener("click",()=>{
  const b=save();
  if(!b)return;

  // Open a tab immediately while the tap is active, then load the generated PDF.
  const preview=window.open("about:blank","_blank");
  const showPdf=()=>{
    try{
      const doc=createBillPDF(b);
      const blob=doc.output("blob");
      const url=URL.createObjectURL(blob);
      if(preview&&!preview.closed){
        preview.location.href=url;
        $("status").textContent="PDF preview khul gaya. Wahan se Print ya Download karein.";
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }else{
        doc.save((b.billNo||"DARYAEE-Bill")+".pdf");
        $("status").textContent="PDF download ho gayi.";
      }
    }catch(error){
      console.error(error);
      if(preview&&!preview.closed)preview.close();
      $("status").textContent="PDF nahi khul payi. Dobara try karein.";
    }
  };

  if(window.jspdf)showPdf();
  else{
    $("status").textContent="PDF library load ho rahi hai...";
    loadJsPDF().then(showPdf).catch(error=>{
      console.error(error);
      if(preview&&!preview.closed)preview.close();
      $("status").textContent="PDF library load nahi hui. Internet check karein.";
    });
  }
});

$("shareBill").addEventListener("click",share);
$("newBill").addEventListener("click",newBill);
$("refreshHistory").addEventListener("click",renderHistory);

/* START */

updateBusinessDisplay();
fillSettingsForm();
fillMasterSettings();
newBill();
renderHistory();

loadJsPDF().catch(()=>{});

if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
  navigator.serviceWorker.register("./sw.js").catch(()=>{});
}
