const firebaseConfig = { 
    apiKey: "AIzaSyCOJPp61xQjNJfk68MEms20XEmaIajKJvY", 
    authDomain: "bahraindelivery-2be5f.firebaseapp.com",
    databaseURL: "https://bahraindelivery-2be5f-default-rtdb.firebaseio.com/",
    projectId: "bahraindelivery-2be5f",
    storageBucket: "bahraindelivery-2be5f.firebasestorage.app",
    messagingSenderId: "1067476878954",
    appId: "1:1067476878954:web:096eaea397030df494ac13"
};

if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
const db = firebase.database();

let messaging = null;
try { messaging = firebase.messaging(); } catch (e) { console.log("المتصفح لا يدعم التنبيهات."); }

let currentPhone = ""; 
let loginAttempts = 0; 
const alertSound = new Audio('https://actions.google.com/sounds/v1/alarms/beep_short.ogg');
const hornSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2857/2857-preview.mp3');
hornSound.preload = "auto";
let hornInterval = null;

function playHornFiveTimes() {
    let count = 0;
    const playLoop = setInterval(() => {
        hornSound.currentTime = 0;
        hornSound.play().catch(e => console.log("تفاعل مع الشاشة لتفعيل الصوت"));
        count++;
        if (count >= 5) clearInterval(playLoop);
    }, 600); 
}

function setupPushNotifications() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js') 
        .then((registration) => Notification.requestPermission())
        .then((permission) => { if (permission === 'granted' && messaging) return messaging.getToken(); })
        .then((token) => { if (token && currentPhone) db.ref('drivers/' + currentPhone).update({ fcmToken: token }); })
        .catch((err) => console.log('خطأ في إعداد التنبيهات:', err));
    }
}

window.showReg = function() { document.getElementById('login-form').style.display = 'none'; document.getElementById('reg-form').style.display = 'block'; };
window.showLogin = function() { document.getElementById('login-form').style.display = 'block'; document.getElementById('reg-form').style.display = 'none'; };

window.driverLogin = function() {
    const phoneInput = document.getElementById('d-phone').value.trim();
    const passInput = document.getElementById('d-pass').value.trim();
    if(!phoneInput || !passInput) return alert("يرجى إدخال البيانات");

    db.ref('drivers/' + phoneInput).once('value', snap => {
        const d = snap.val();
        if (!snap.exists()) return alert("رقم الهاتف هذا غير مسجل لدينا");
        if (d.status === "suspended") return alert("هذا الحساب موقوف حالياً. يرجى التواصل مع الإدارة.");

        if (d.pass === passInput) {
            if (d.status !== "yes" && d.status !== "active") return alert("حسابك بانتظار التفعيل");
            loginAttempts = 0; currentPhone = phoneInput;
            document.getElementById('auth-screen').style.display = 'none';
            document.getElementById('main-app').style.display = 'block';
            document.getElementById('nav-bar').style.display = 'flex';
            document.getElementById('d-name-display').innerText = d.name;
            
            loadOrders(); loadHistory(); watchWallet(); watchNewOrders(); setupPushNotifications(); 
        } else {
            loginAttempts++;
            let remaining = 6 - loginAttempts;
            if (loginAttempts >= 6) {
                db.ref('drivers/' + phoneInput).update({ status: "suspended" });
                alert("تم إيقاف حسابك تلقائياً بسبب إدخال كلمة السر خطأ لـ 6 محاولات. راجع الإدارة.");
                loginAttempts = 0;
            } else {
                alert(`كلمة السر غير صحيحة! تبقى لك ${remaining} محاولات قبل قفل الحساب.`);
            }
        }
    });
};

function watchNewOrders() {
    db.ref('orders').on('value', snap => {
        let hasWaitingOrder = false;
        snap.forEach(child => { 
            let o = child.val();
            if (o.status === 'waiting' && !(o.cancellations && o.cancellations[currentPhone])) {
                hasWaitingOrder = true; 
            }
        });
        if (hasWaitingOrder) {
            if (!hornInterval) { playHornFiveTimes(); hornInterval = setInterval(playHornFiveTimes, 180000); }
        } else {
            if (hornInterval) { clearInterval(hornInterval); hornInterval = null; }
        }
    });
}

function watchWallet() {
    db.ref('drivers/' + currentPhone + '/wallet').on('value', snap => {
        const val = parseFloat(snap.val() || 0);
        const walletEl = document.getElementById('wallet-val');
        if(walletEl) { walletEl.innerText = val.toFixed(3) + " د.ب"; walletEl.style.color = val < 0 ? "#ff4d4d" : "#FFD700"; }
    });
}

window.requestJoin = function() {
    const name = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const pass = document.getElementById('reg-pass').value.trim();
    if (!name || !phone || !pass) return alert("يرجى ملء كافة الخانات");

    db.ref('drivers/' + phone).once('value', snap => {
        if (snap.exists()) alert("عذراً، هذا الرقم مسجل بالفعل!");
        else {
            db.ref('drivers/' + phone).set({ name: name, phone: phone, pass: pass, status: "no", wallet: 0, completedCount: 0, canceledCount: 0 })
            .then(() => { alert("تم إرسال الطلب بنجاح!"); window.showLogin(); });
        }
    });
};

window.switchPage = function(p) {
    document.getElementById('page-current').style.display = (p === 'home' ? 'block' : 'none');
    document.getElementById('page-history').style.display = (p === 'history' ? 'block' : 'none');
    document.getElementById('nav-home').classList.toggle('active', p === 'home');
    document.getElementById('nav-history').classList.toggle('active', p === 'history');
};

function formatMapLink(link, lat, lng) {
    if (lat && lng) return `https://www.google.com/maps/search/?api=1&query=$${lat},${lng}`;
    if (!link) return '#';
    if (link.includes('q=')) { const qParam = link.split('q=')[1].split('&')[0]; return `https://www.google.com/maps/search/?api=1&query=$${qParam}`; }
    if (link.match(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)) return `https://www.google.com/maps/search/?api=1&query=$${link}`;
    return link;
}

window.openIbanModal = function() {
    document.getElementById('iban-modal').style.display = 'flex';
    db.ref('drivers/' + currentPhone).once('value', snap => {
        const d = snap.val();
        const bNumber = document.getElementById('iban-number');
        const bNumberConfirm = document.getElementById('iban-number-confirm');
        const saveBtn = document.getElementById('btn-save-iban');
        const delBtn = document.getElementById('btn-delete-iban');
        const desc = document.getElementById('iban-desc');

        if (d.ibanDeleted) {
            bNumber.style.display = 'none';
            if (bNumberConfirm) bNumberConfirm.style.display = 'none';
            saveBtn.style.display = 'none'; 
            delBtn.style.display = 'none';
            desc.innerText = "تم حذف حسابك البنكي. الرجاء التواصل مع الإدارة لإضافة حساب جديد.";
            desc.style.color = "var(--bh-red)"; desc.style.fontWeight = "bold";
        } else if (d.ibanNumber) {
            bNumber.style.display = 'block';
            if (bNumberConfirm) bNumberConfirm.style.display = 'none';
            bNumber.value = d.ibanNumber; bNumber.readOnly = true; bNumber.style.background = "#f0f0f0";
            saveBtn.style.display = 'none'; 
            delBtn.style.display = 'block';
            desc.innerText = "بياناتك المحفوظة. لا يمكنك التعديل عليها بنفسك.";
            desc.style.color = "#666"; desc.style.fontWeight = "normal";
        } else {
            bNumber.style.display = 'block';
            if (bNumberConfirm) { 
                bNumberConfirm.style.display = 'block'; 
                bNumberConfirm.value = ""; 
            }
            bNumber.value = ""; bNumber.readOnly = false; bNumber.style.background = "white";
            saveBtn.style.display = 'block'; 
            delBtn.style.display = 'none';
            desc.innerText = "يمكنك إدخال حسابك البنكي لتحويل مستحقاتك. يُسمح بإدخاله مرة واحدة فقط.";
            desc.style.color = "#666"; desc.style.fontWeight = "normal";
        }
    });
};

window.closeIbanModal = function() { document.getElementById('iban-modal').style.display = 'none'; };

window.saveIban = function() {
    const bNumber = document.getElementById('iban-number').value.trim();
    const bNumberConfirm = document.getElementById('iban-number-confirm') ? document.getElementById('iban-number-confirm').value.trim() : "";

    if (!bNumber) return alert("يرجى إدخال رقم الآيبان");
    if (!bNumberConfirm) return alert("يرجى إدخال رقم الآيبان مرة أخرى في حقل التأكيد");
    if (bNumber !== bNumberConfirm) return alert("رقم الآيبان غير متطابق! يرجى التأكد من الرقمين.");

    if (!confirm("تأكيد: هل أنت متأكد من البيانات؟ لا يمكنك تعديلها لاحقاً بنفسك.")) return;

    db.ref('drivers/' + currentPhone).update({ ibanNumber: bNumber }).then(() => {
        alert("تم حفظ بياناتك بنجاح.");
        closeIbanModal();
    });
};

window.requestIbanChange = function() {
    if(confirm("هل أنت متأكد من رغبتك في حذف الحساب البنكي؟\nتنبيه مهم: لن تتمكن من إضافة حساب آخر بنفسك بعد الحذف!")) {
        db.ref('drivers/' + currentPhone).update({ 
            ibanNumber: null, ibanDeleted: true, bankName: null
        }).then(() => {
            alert("تم حذف الحساب من النظام. الرجاء التواصل معنا لإضافة الحساب الجديد.");
            closeIbanModal();
        });
    }
};

function loadOrders() {
    db.ref('orders').on('value', snap => {
        const list = document.getElementById('orders-list');
        if (!list) return; list.innerHTML = "";
        
        let htmlStr = ""; 

        snap.forEach(child => {
            const o = child.val();
            const id = child.key;
            let sLower = (o.status || '').toLowerCase();
            
            if (sLower === "waiting" || (o.driver === currentPhone && !sLower.includes('finish') && !sLower.includes('cancel') && sLower !== 'ملغي' && sLower !== 'completed')) {
                const isAccepted = (o.driver === currentPhone);
                const isCancelReq = (sLower === "cancel_requested");
                if (isCancelReq && isAccepted) alertSound.play(); 

                const orderCreator = o.user || "غير متوفر";
                
                let originalTotalDelPrice = parseFloat(o.price || 0);
                let finalTotalDelPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : originalTotalDelPrice);
                
                let deliveries = [];
                if (o.isBundle && o.deliveries) {
                    deliveries = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
                } else {
                    deliveries = [{
                        dArea: o.dArea, dPhone: o.dPhone, dBlock: o.dBlock, dRoad: o.dRoad, dHouse: o.dHouse, dType: o.dType, dLink: o.dLink, dropoff: o.dropoff, price: o.price, method: o.method || 'Cash', dCollection: o.collectionAmount || "0", lat: o.lat, lng: o.lng, customDriverProfit: o.customDriverProfit
                    }];
                }

                let applyCap = (deliveries && deliveries.length > 1);
                
                let totalNetProfit = 0; let totalCashToCollect = 0; let dropoffHtml = "";

                deliveries.forEach((del, idx) => {
                    let deliveryFeeOriginal = parseFloat(del.price || o.price || 0);
                    let productPrice = parseFloat(del.dCollection || o.collectionAmount || 0);
                    
                    let methodStr = (del.method || o.method || '').toLowerCase();
                    let isOnline = (methodStr === 'benefit' || methodStr === 'wallet' || methodStr === 'online' || finalTotalDelPrice === 0);
                    
                    let itemRatio = originalTotalDelPrice > 0 ? (deliveryFeeOriginal / originalTotalDelPrice) : (deliveries.length > 0 ? 1/deliveries.length : 1);
                    let deliveryFeeRemaining = finalTotalDelPrice * itemRatio;
                    
                    let netProfit = 0;
                    if (del.customDriverProfit !== undefined && del.customDriverProfit !== null && del.customDriverProfit !== "") {
                        netProfit = parseFloat(del.customDriverProfit);
                    } else {
                        let commissionRate = (deliveryFeeOriginal <= 1.0) ? 0.10 : (deliveryFeeOriginal <= 1.8) ? 0.15 : (deliveryFeeOriginal <= 2.2) ? 0.20 : 0.25;
                        let rawProfit = deliveryFeeOriginal - (deliveryFeeOriginal * commissionRate);
                        
                        if (applyCap) {
                            if (rawProfit <= 1.600) { netProfit = rawProfit; }
                            else if (rawProfit > 1.600 && rawProfit <= 2.700) { netProfit = 1.600; }
                            else { netProfit = rawProfit; }
                        } else {
                            netProfit = rawProfit; 
                        }
                    }
                    
                    totalNetProfit += netProfit;
                    
                    let customerMustPay = 0;
                    let tagText = "";

                    if (isOnline) {
                        customerMustPay = productPrice;
                        tagText = productPrice > 0 ? 'تحصيل 📦' : 'مدفوع 💳';
                    } else {
                        customerMustPay = productPrice + deliveryFeeRemaining;
                        tagText = 'كاش 💵';
                    }

                    totalCashToCollect += customerMustPay;

                    let specificCollectionUI = "";
                    if (isAccepted) {
                        if (customerMustPay > 0) specificCollectionUI = `<div style="background:#fffbe6; padding:10px; text-align:center; border-radius:8px; margin-top:10px; border:2px dashed #f1c40f; color:#967117;">💰 <b>المطلوب استلامه من هذا الزبون:</b><br><b style="font-size:18px;">${customerMustPay.toFixed(3)} د.ب</b></div>`;
                        else specificCollectionUI = `<div style="background:#eef6ff; padding:10px; text-align:center; border-radius:8px; margin-top:10px; border:1px dashed #005EB8; color:#005EB8;">✅ <b>المطلوب استلامه من هذا الزبون:</b><br><b style="font-size:18px;">0.000 د.ب</b><br><small>(لا يوجد تحصيل / التوصيل مدفوع)</small></div>`;
                    }

                    const mapLinkD = formatMapLink(del.dropoff, del.lat, del.lng);
                    
                    dropoffHtml += `
                        <div style="border: 1px solid #ddd; padding: 10px; border-radius: 8px; margin-bottom: 10px; background:#fefefe;">
                            <b style="color:var(--red);">📍 موقع تسليم ${idx + 1} <small style="color:#555;">(${tagText})</small></b>
                            <div class="info-row"><span class="info-label">المنطقة:</span> <span>${del.dArea || '-'}</span></div>
                            <div class="info-row"><span class="info-label">الموقع:</span> <a href="${mapLinkD}" target="_blank" style="color:green; font-weight:bold;">فتح الخريطة 📍</a></div>
                            <div class="info-row"><span class="info-label">رابط:</span> ${del.dLink ? `<a href="${del.dLink}" target="_blank" style="color:blue; text-decoration:underline;">رابط الزبون 🔗</a>` : '<span>-</span>'}</div>
                            ${isAccepted ? `<hr><div class="info-row"><span class="info-label">الهاتف:</span> <span dir="ltr">${del.dPhone || '-'}</span></div><div class="info-row"><span class="info-label">المنزل:</span> <span>${del.dHouse || '-'}</span></div><div class="info-row"><span class="info-label">الطريق:</span> <span>${del.dRoad || '-'}</span></div><div class="info-row"><span class="info-label">المجمع:</span> <span>${del.dBlock || '-'}</span></div><div class="info-row"><span class="info-label">الشقة:</span> <span>${del.dType || '-'}</span></div>` : '<p style="text-align:center; color:grey; font-size:12px; margin-top:10px;">اقبل الطلب لعرض البيانات</p>'}
                            ${specificCollectionUI}
                        </div>`;
                });

                let paymentLabel = "";
                let badgeStyle = "";
                
                if (deliveries.length > 1) {
                    paymentLabel = `طلب مجمع (${deliveries.length})`;
                    badgeStyle = "background:#f39c12; color:#fff; border:1px solid #e67e22;";
                } else {
                    let singleMethodStr = (deliveries[0].method || o.method || '').toLowerCase();
                    let singleProductPrice = parseFloat(deliveries[0].dCollection || o.collectionAmount || 0);
                    let singleIsOnline = (singleMethodStr === 'benefit' || singleMethodStr === 'wallet' || singleMethodStr === 'online' || finalTotalDelPrice === 0);

                    if (singleIsOnline) {
                        if (singleProductPrice > 0) {
                            paymentLabel = "تحصيل 📦";
                            badgeStyle = "background:#fffbe6; color:#967117; border:1px solid #f1c40f;";
                        } else {
                            paymentLabel = "مدفوع 💳";
                            badgeStyle = "background:#eef6ff; color:#005EB8; border:1px solid #005EB8;";
                        }
                    } else {
                        paymentLabel = "كاش 💵";
                        badgeStyle = "background:#fff2f2; color:#DA291C; border:1px solid #DA291C;";
                    }
                }

                let collectionBoxHtml = "";
                if (isAccepted && totalCashToCollect > 0) collectionBoxHtml = `<div style="background: #e8f5e9; border: 1px dashed #27ae60; padding: 10px; border-radius: 8px; margin-top: 10px; text-align: center;"><b style="color: #1e7e34; font-size: 13px;">💵 إجمالي الكاش المطلوب استلامه للطلب كامل:</b><br><span style="font-size: 18px; font-weight: bold; color: #333;">${totalCashToCollect.toFixed(3)} د.ب</span></div>`;
                else if (isAccepted && totalCashToCollect === 0) collectionBoxHtml = `<div style="background: #eef6ff; border: 1px dashed #005EB8; padding: 10px; border-radius: 8px; margin-top: 10px; text-align: center;"><b style="color: #005EB8; font-size: 13px;">✅ لا يوجد تحصيل كاش (الكل مدفوع)</b></div>`;

                const creatorBoxHtml = `<div style="background: #f4f6f9; border: 1px dashed #4b6584; padding: 10px; border-radius: 8px; margin-top: 10px; text-align: center;"><b style="color: #4b6584; font-size: 13px;">👤 مرجع الطلب (المتجر/العميل):</b><br><a href="tel:${orderCreator}" style="font-size: 18px; font-weight: bold; color: #2d98da; text-decoration: none;" dir="ltr">${orderCreator} 📞</a></div>`;
                const mapLinkP = formatMapLink(o.pickup, o.lat, o.lng);

                htmlStr += `
                <div class="order-card" style="${isCancelReq ? 'border: 3px solid #DA291C; background: #fff8f8;' : ''}">
                    <div class="order-header" style="align-items:center;">
                        <span>طلب #${id.slice(-5)} <small style="display:block; font-size:10px; padding:2px 5px; border-radius:4px; margin-top:3px; text-align:center; ${badgeStyle}">${paymentLabel}</small></span>
                        <span style="color:var(--bh-red); text-align:left; font-size:11px;">مجموع صافي ربحك:<br><b style="font-size:16px;">${totalNetProfit.toFixed(3)} د.ب</b></span>
                    </div>
                    ${isAccepted ? collectionBoxHtml + creatorBoxHtml : ''}
                    <div class="location-btns">
                        <button class="btn-loc active" id="btn-p-${id}" onclick="window.showTab('${id}','p')">الاستلام</button>
                        <button class="btn-loc" id="btn-d-${id}" onclick="window.showTab('${id}','d')">التسليم (${deliveries.length})</button>
                    </div>
                    <div id="box-p-${id}" class="details-box" style="display:block;">
                        <div class="info-row"><span class="info-label">نوع المنتج:</span> <span style="color:var(--blue); font-weight:bold;">${o.pItemType || 'غير محدد'}</span></div>
                        <div class="info-row"><span class="info-label">المنطقة:</span> <span>${o.pArea || '-'}</span></div>
                        <div class="info-row"><span class="info-label">الموقع:</span> <a href="${mapLinkP}" target="_blank" style="color:green; font-weight:bold;">فتح الخريطة 📍</a></div>
                        <div class="info-row"><span class="info-label">رابط:</span> ${o.pLink ? `<a href="${o.pLink}" target="_blank" style="color:blue; text-decoration:underline;">رابط الزبون 🔗</a>` : '<span>-</span>'}</div>
                        ${isAccepted ? `<hr><div class="info-row"><span class="info-label">الهاتف:</span> <span dir="ltr">${o.pPhone || o.phone || '-'}</span></div><div class="info-row"><span class="info-label">المنزل:</span> <span>${o.pHouse || '-'}</span></div><div class="info-row"><span class="info-label">الطريق:</span> <span>${o.pRoad || '-'}</span></div><div class="info-row"><span class="info-label">المجمع:</span> <span>${o.pBlock || '-'}</span></div><div class="info-row"><span class="info-label">الشقة:</span> <span>${o.pType || '-'}</span></div>` : '<p style="text-align:center; color:grey; font-size:12px; margin-top:10px;">اقبل الطلب لعرض كامل البيانات</p>'}
                    </div>
                    <div id="box-d-${id}" class="details-box" style="display:none; padding:5px;">${dropoffHtml}</div>
                    <div style="padding:10px; display:flex; flex-direction:column; gap:8px;">
                        ${sLower === "waiting" ? `<button class="btn-red" onclick="window.acceptOrder('${id}')">قبول الطلب ✅</button>` : ''}
                        ${sLower === "accepted" ? `<button class="btn-red" style="background:var(--blue)" onclick="window.pickOrder('${id}')">تم الاستلام من المحل 📦</button>` : ''}
                        ${sLower === "picked_up" ? `<button class="btn-red" style="background:var(--success)" onclick="window.finishOrder('${id}')">تم تسليم الجميع 🏁</button>` : ''}
                        ${isAccepted && sLower === "accepted" ? `<button class="btn-loc" style="color:red; border-color:red" onclick="window.cancelByDriver('${id}')">إلغاء من طرفي ❌</button>` : ''}
                    </div>
                </div>`;
            }
        });

        htmlStr += `<div style="height: 90px; width: 100%; clear: both;"></div>`;
        list.innerHTML = htmlStr;
    });
}

window.acceptOrder = function(id) {
    db.ref('orders').once('value', snap => {
        let active = false;
        snap.forEach(c => { 
            let s = (c.val().status || '').toLowerCase();
            if(c.val().driver === currentPhone && (s === 'accepted' || s === 'picked_up')) active = true; 
        });
        if(active) return alert("لديك طلب نشط حالياً 🚫");
        if(confirm("تأكيد قبول الطلب؟")) db.ref('orders/'+id).update({ status:'accepted', driver:currentPhone, driverPhone:currentPhone });
    });
};

window.pickOrder = function(id) { if(confirm("هل تم استلام الطلب من المحل؟")) db.ref('orders/'+id).update({ status:'picked_up' }); };

// ====== هنا تم التعديل الجذري والنهائي لحل مشكلة المحفظة والخصم ======
window.finishOrder = function(id) {
    if(confirm("هل متأكد أنك سلمت جميع الطلبات للزبائن بنجاح؟")) {
        db.ref('orders/' + id).once('value', snap => {
            const o = snap.val();

            // تجهيز البيانات سواء كان طلب مجمع أو عادي بشكل آمن لتفادي أخطاء السيرفر
            let deliveries = [];
            if (o.isBundle && o.deliveries) {
                deliveries = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
            } else {
                deliveries = [{ 
                    price: o.price, 
                    method: o.method || 'Cash', 
                    dCollection: o.collectionAmount || 0, 
                    customDriverProfit: o.customDriverProfit 
                }];
            }
            
            let applyCap = (deliveries && deliveries.length > 1);

            db.ref('drivers/' + currentPhone).once('value', dSnap => {
                const d = dSnap.val();
                let currentWallet = parseFloat(d.wallet || 0);
                let walletChange = 0;

                deliveries.forEach(del => {
                    // تعريف المتغيرات وتجنب الـ NaN
                    let deliveryFeeOriginal = parseFloat(del.price || o.price || 0);
                    if (isNaN(deliveryFeeOriginal)) deliveryFeeOriginal = 0;

                    let productPrice = parseFloat(del.dCollection || o.collectionAmount || 0);
                    if (isNaN(productPrice)) productPrice = 0;
                    
                    // 1. حساب ربح المندوب الصافي من هذه التوصيلة
                    let netProfit = 0;
                    if (del.customDriverProfit !== undefined && del.customDriverProfit !== null && del.customDriverProfit !== "") {
                        netProfit = parseFloat(del.customDriverProfit);
                    } else {
                        let commissionRate = (deliveryFeeOriginal <= 1.0) ? 0.10 : (deliveryFeeOriginal <= 1.8) ? 0.15 : (deliveryFeeOriginal <= 2.2) ? 0.20 : 0.25;
                        let rawProfit = deliveryFeeOriginal - (deliveryFeeOriginal * commissionRate);
                        
                        if (applyCap) {
                            if (rawProfit <= 1.600) { netProfit = rawProfit; }
                            else if (rawProfit > 1.600 && rawProfit <= 2.700) { netProfit = 1.600; }
                            else { netProfit = rawProfit; }
                        } else {
                            netProfit = rawProfit;
                        }
                    }

                    // - الإجراء الأول: إضافة الربح لمحفظة المندوب
                    walletChange += netProfit;

                    // - الإجراء الثاني: خصم مبلغ التحصيل من المحفظة (خصم مباشر وإجباري كما طلبت)
                    if (productPrice > 0) {
                        walletChange -= productPrice;
                    }
                });

                // تطبيق الرصيد الجديد في السيرفر
                let newWallet = currentWallet + walletChange;
                const updates = {};
                updates['/orders/' + id + '/status'] = 'finished';
                updates['/orders/' + id + '/finishedAt'] = Date.now(); 
                updates['/drivers/' + currentPhone + '/wallet'] = newWallet;
                updates['/drivers/' + currentPhone + '/completedCount'] = (d.completedCount || 0) + 1;

                db.ref().update(updates).then(() => { 
                    alert("تم الإتمام. رصيدك الجديد: " + newWallet.toFixed(3) + " د.ب ✅"); 
                });
            });
        });
    }
};

window.cancelByDriver = function(id) {
    let r = prompt("الرجاء كتابة سبب الإلغاء (أو اضغط OK للإلغاء مباشرة):");
    
    if(r !== null) { 
        db.ref('orders/'+id).once('value', snap => {
            let o = snap.val();
            let cancels = o.cancellations || {};
            cancels[currentPhone] = { reason: r || "بدون سبب", time: Date.now() };

            db.ref('orders/'+id).update({ 
                status: 'waiting', 
                driver: null,
                driverPhone: null,
                driverName: null,
                cancellations: cancels 
            }); 
        });

        db.ref('drivers/' + currentPhone).once('value', snap => {
            let d = snap.val();
            if(d) db.ref('drivers/' + currentPhone).update({ canceledCount: (d.canceledCount || 0) + 1 });
        });
    }
};

window.showTab = function(id, t) {
    const boxP = document.getElementById(`box-p-${id}`), boxD = document.getElementById(`box-d-${id}`);
    const btnP = document.getElementById(`btn-p-${id}`), btnD = document.getElementById(`btn-d-${id}`);
    if(t === 'p') { boxP.style.display = 'block'; boxD.style.display = 'none'; btnP.style.background = '#DA291C'; btnP.style.color = '#fff'; btnD.style.background = '#fff'; btnD.style.color = '#333'; }
    else { boxP.style.display = 'none'; boxD.style.display = 'block'; btnD.style.background = '#DA291C'; btnD.style.color = '#fff'; btnP.style.background = '#fff'; btnP.style.color = '#333'; }
};

window.historyOrderDetails = {};

function openHistoryModal(id) {
    const content = window.historyOrderDetails[id];
    if (content) {
        document.getElementById('history-modal-content').innerHTML = content;
        document.getElementById('history-modal').style.display = 'flex';
    }
};

function closeHistoryModal() {
    document.getElementById('history-modal').style.display = 'none';
};

function ensureHistoryModalExists() {
    if (!document.getElementById('history-modal')) {
        const modalHtml = `
        <div id="history-modal" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.8); z-index:9999; justify-content:center; align-items:center; padding:20px; box-sizing:border-box;">
            <div style="background:white; padding:25px; border-radius:20px; width:100%; max-width:400px; position:relative; max-height:85vh; display:flex; flex-direction:column; box-shadow: 0 10px 25px rgba(0,0,0,0.2);">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #eee; padding-bottom:15px; margin-bottom:15px;">
                    <h3 style="margin:0; color:#333; font-size:18px;">تفاصيل الطلب</h3>
                    <button onclick="closeHistoryModal()" style="background:none; border:none; font-size:35px; color:#888; cursor:pointer; line-height:1; padding:0;">×</button>
                </div>
                <div id="history-modal-content" style="overflow-y:auto; flex:1; padding-right:5px; text-align:right; font-size:13px;"></div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }
}

function loadHistory() {
    ensureHistoryModalExists(); 
    db.ref('orders').on('value', snap => {
        const hist = document.getElementById('history-list');
        if(!hist) return; hist.innerHTML = "";
        window.historyOrderDetails = {}; 

        let historyArray = [];
        snap.forEach(c => {
            const o = c.val();
            let sLower = (o.status || '').toLowerCase();
            
            let isMyFinished = (o.driver === currentPhone && (sLower === "finished" || sLower === "completed"));
            let isMyCanceled = (o.cancellations && o.cancellations[currentPhone] && o.driver !== currentPhone);
            
            if(isMyFinished || isMyCanceled) {
                o.orderKey = c.key;
                historyArray.push(o);
            }
        });

        const now = Date.now();
        let htmlStr = ""; 

        historyArray.reverse().forEach(o => {
            let orderTimeText = "وقت غير متوفر";
            if (o.timestamp) {
                const date = new Date(o.timestamp);
                const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
                const bhDate = new Date(utc + (3600000 * 3)); 
                let timeStr = bhDate.toLocaleString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
                if (timeStr.includes('AM')) timeStr = timeStr.replace('AM', 'PM'); else if (timeStr.includes('PM')) timeStr = timeStr.replace('PM', 'AM'); else if (timeStr.includes('am')) timeStr = timeStr.replace('am', 'PM'); else if (timeStr.includes('pm')) timeStr = timeStr.replace('pm', 'AM');
                orderTimeText = timeStr;
            }

            let sLower = (o.status || '').toLowerCase();
            let isFinished = (o.driver === currentPhone && (sLower === 'finished' || sLower === 'completed'));
            let isCanceled = (o.cancellations && o.cancellations[currentPhone] && o.driver !== currentPhone);

            let totalNetProfit = 0;
            let originalTotalDelPrice = parseFloat(o.price || 0);
            let finalTotalDelPrice = parseFloat(o.finalPriceCustomer !== undefined ? o.finalPriceCustomer : originalTotalDelPrice);

            let deliveries = [];
            if (o.isBundle && o.deliveries) {
                deliveries = Array.isArray(o.deliveries) ? o.deliveries : Object.values(o.deliveries);
            } else {
                deliveries = [{
                    dArea: o.dArea, dPhone: o.dPhone, dBlock: o.dBlock, dRoad: o.dRoad, dHouse: o.dHouse, dType: o.dType, dLink: o.dLink, dropoff: o.dropoff, price: o.price, method: o.method || 'Cash', dCollection: o.collectionAmount || "0", lat: o.lat, lng: o.lng, customDriverProfit: o.customDriverProfit
                }];
            }
            
            let applyCap = (deliveries && deliveries.length > 1);

            let finishedTime = o.finishedAt || o.timestamp;
            let timePassedMs = now - finishedTime;
            let sixtyMinsMs = 60 * 60 * 1000; 

            deliveries.forEach((del) => {
                let price = parseFloat(del.price || o.price || 0);
                let netProfit = 0;
                if (del.customDriverProfit !== undefined && del.customDriverProfit !== null && del.customDriverProfit !== "") {
                    netProfit = parseFloat(del.customDriverProfit);
                } else {
                    let commissionRate = (price <= 1.0) ? 0.10 : (price <= 1.8) ? 0.15 : (price <= 2.2) ? 0.20 : 0.25;
                    let rawProfit = price - (price * commissionRate);
                    if (applyCap) {
                        if (rawProfit <= 1.600) { netProfit = rawProfit; } 
                        else if (rawProfit > 1.600 && rawProfit <= 2.700) { netProfit = 1.600; } 
                        else { netProfit = rawProfit; }
                    } else { netProfit = rawProfit; }
                }
                if(isFinished) totalNetProfit += netProfit;
            });

            if ((isFinished && timePassedMs <= sixtyMinsMs) || isCanceled) {
                let fullDeliveriesHtml = "";
                deliveries.forEach((del, idx) => {
                    let mapLinkD = formatMapLink(del.dropoff, del.lat, del.lng);
                    let productPrice = parseFloat(del.dCollection || o.collectionAmount || 0);
                    
                    let methodStr = (del.method || o.method || '').toLowerCase();
                    let isOnline = (methodStr === 'benefit' || methodStr === 'wallet' || methodStr === 'online' || finalTotalDelPrice === 0);
                    
                    let tagText = isOnline ? (productPrice > 0 ? 'تحصيل 📦' : 'مدفوع 💳') : 'كاش 💵';

                    fullDeliveriesHtml += `
                        <div style="margin-bottom:10px; padding-bottom:10px; ${idx < deliveries.length - 1 ? 'border-bottom:1px solid #eee;' : ''}">
                            <b style="color:var(--success); font-size:14px;">🎯 بيانات التسليم ${deliveries.length > 1 ? (idx+1) : ''} <small style="color:#666;">(${tagText})</small>:</b>
                            <div class="info-row"><span class="info-label">الهاتف:</span> <span dir="ltr">${del.dPhone || '-'}</span></div>
                            <div class="info-row"><span class="info-label">المنطقة:</span> <span>${del.dArea || '-'}</span></div>
                            <div class="info-row"><span class="info-label">المجمع:</span> <span>${del.dBlock || '-'}</span></div>
                            <div class="info-row"><span class="info-label">طريق:</span> <span>${del.dRoad || '-'}</span></div>
                            <div class="info-row"><span class="info-label">منزل:</span> <span>${del.dHouse || '-'}</span></div>
                            <div class="info-row"><span class="info-label">الشقة:</span> <span>${del.dType || '-'}</span></div>
                            <div class="info-row"><span class="info-label">رابط الزبون:</span> ${del.dLink ? `<a href="${del.dLink}" target="_blank" style="color:blue;">فتح الرابط 🔗</a>` : '-'}</div>
                            <div class="info-row"><span class="info-label">موقع الخريطة:</span> <a href="${mapLinkD}" target="_blank" style="color:green; font-weight:bold;">فتح الخريطة 📍</a></div>
                        </div>
                    `;
                });

                let mapLinkP = formatMapLink(o.pickup, o.lat, o.lng);
                let fullPickupHtml = `
                    <div style="margin-bottom:10px; padding-bottom:10px; border-bottom:1px solid #ddd;">
                        <b style="color:var(--bh-red); font-size:14px;">📍 بيانات الاستلام:</b>
                        <div class="info-row"><span class="info-label">نوع المنتج:</span> <span style="color:var(--blue); font-weight:bold;">${o.pItemType || 'غير محدد'}</span></div>
                        <div class="info-row"><span class="info-label">الهاتف:</span> <span dir="ltr">${o.pPhone || o.phone || '-'}</span></div>
                        <div class="info-row"><span class="info-label">المنطقة:</span> <span>${o.pArea || '-'}</span></div>
                        <div class="info-row"><span class="info-label">المجمع:</span> <span>${o.pBlock || '-'}</span></div>
                        <div class="info-row"><span class="info-label">طريق:</span> <span>${o.pRoad || '-'}</span></div>
                        <div class="info-row"><span class="info-label">منزل:</span> <span>${o.pHouse || '-'}</span></div>
                        <div class="info-row"><span class="info-label">الشقة:</span> <span>${o.pType || '-'}</span></div>
                        <div class="info-row"><span class="info-label">رابط الزبون:</span> ${o.pLink ? `<a href="${o.pLink}" target="_blank" style="color:blue;">فتح الرابط 🔗</a>` : '-'}</div>
                        <div class="info-row"><span class="info-label">موقع الخريطة:</span> <a href="${mapLinkP}" target="_blank" style="color:green; font-weight:bold;">فتح الخريطة 📍</a></div>
                    </div>
                `;

                let detailsContent = `
                    ${isCanceled ? `<div style="background:#fff2f2; color:#DA291C; padding:8px; border-radius:6px; margin-bottom:10px; border:1px dashed #DA291C;"><b>سبب الإلغاء:</b> ${o.cancellations[currentPhone].reason}</div>` : ''}
                    ${fullPickupHtml}
                    ${fullDeliveriesHtml}
                `;
                
                window.historyOrderDetails[o.orderKey] = detailsContent;
            }

            let cardClickAction = window.historyOrderDetails[o.orderKey] 
                ? `onclick="openHistoryModal('${o.orderKey}')"` 
                : ``;

            htmlStr += `
                <div class="order-card" style="padding:15px; margin-bottom:10px; border-right: 5px solid ${isFinished ? '#27ae60' : '#DA291C'}; ${window.historyOrderDetails[o.orderKey] ? 'cursor:pointer;' : ''}" ${cardClickAction}>
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <b style="font-size:14px;">طلب #${o.orderKey.slice(-5)} ${o.isBundle ? '<span style="color:#f39c12; font-size:12px;">(مجمع)</span>' : ''}</b><br>
                            <small style="color:#666;"><i class="far fa-clock"></i> ${orderTimeText}</small>
                        </div>
                        <div style="text-align:left;">
                            <span style="color:var(--bh-red); font-size:11px;">صافي ربحك:</span><br>
                            <span style="color:var(--bh-red); font-weight:bold;">${totalNetProfit.toFixed(3)} د.ب</span><br>
                            <small style="color:${isFinished ? '#27ae60' : '#DA291C'}; font-size:11px; font-weight:bold;">
                                ${isFinished ? 'مكتمل ✅' : 'ملغي ❌'}
                            </small>
                        </div>
                    </div>
                </div>`;
        });

        htmlStr += `<div style="height: 90px; width: 100%; clear: both;"></div>`;
        hist.innerHTML = htmlStr;
    });
}

document.addEventListener('click', function() { hornSound.play().then(() => { hornSound.pause(); hornSound.currentTime = 0; }).catch(() => {}); }, { once: true });