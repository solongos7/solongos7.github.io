
        var API_URL = 'https://script.google.com/macros/s/AKfycbwRF0YrXt0LqjcMWOVKMwKdzzAoylRGkSJwOKh_SsnV1fjBpku9LIKYhkyDeWUv8V5k2Q/exec';
        var SHEET_URL = 'https://docs.google.com/spreadsheets/d/12YkvPwutFnh669zRfavLEabSP5kKPhU2ZqP7DCh0w8A/edit?usp=sharing';
        var SETTINGS_CACHE_KEY = 'school_system_settings_cache_v3';
        var T = { blue:'#007AFF', indigo:'#5856D6', green:'#34C759', amber:'#FF9500', red:'#FF3B30', text:'#1C1C1E', text2:'#6E6E73', text3:'#AEAEB2', sep:'#E5E5EA', fill:'#F2F2F7', card:'#FFFFFF' };

        // 교감용 화면은 같은 페이지를 ?admin 으로 연다(duty-survey.html 머리말에서 표시).
        var IS_ADMIN_PAGE = document.documentElement.classList.contains('admin-page');
        // support.js 가 화면을 그린 뒤 이 파일을 한 번 더 실행한다. 새로고침 뒤 자동 로그인과 겹쳐도 풀리지 않도록
        // 로그인 상태와 받아 온 설정은 이미 값이 있으면 그대로 둔다.
        var teacherRows = teacherRows || [];
        var isAdminAuthenticated = isAdminAuthenticated || false;
        var adminKey = adminKey || '';
        var isSubmitting = false;
        var currentDetailId = null;
        var currentSortKey = 'order';
        var currentSortOrder = 'asc';
        var adminSessionVersion = adminSessionVersion || 0;
        // 교감 직접 입력 중이면 {id, version, name, initial}. id 가 비어 있으면 새 입력이다.
        var adminEntry = adminEntry || null;

        var DEFAULT_SUBJECTS = ["국어", "도덕", "일반사회", "지리", "역사", "물리", "화학", "생물", "지구과학", "체육", "음악", "미술", "영어", "정보", "일본어", "진로", "사서", "특수"];
        var DEFAULT_DEPT_HEADS = ["교무기획부장","교육과정부장","학생생활안전부장","진로진학부장","창의체험부장","정보과학부장","방과후학교부장","1학년부장","2학년부장","3학년부장"];
        var DEFAULT_DEPT_DUTIES = ["교무기획부","교육과정부","학생생활안전부","진로진학상담부","창의체험활동부","정보과학부","방과후학교부","1학년부","2학년부","3학년부","환경위생부"];
        // 설정 시트 E열(부서목록)·F열(부서업무분장) 짝. 서버가 deptDutyTasks 를 주지 않을 때 쓴다.
        var DEFAULT_DEPT_TASKS = {"교무기획부":["기획","방송/장학","수업/학적","학교생활기록부","특수1","특수2"],"교육과정부":["기획","특색사업"],"교육연구부":["평가1","평가2"],"학생생활안전부":["기획","학생자치","전문상담"],"창의체험활동부":["기획"],"진로진학부":["부장"],"인문사회부":["사서"],"수리과학정보부":["기획"],"예체능부":["기획","보건"],"1학년부":["기획","학생부/환경/봉사/장학","행사","교내외평가","방과후","출결/생활지도","특색활동/자기주도적학습"],"2학년부":["기획","행사","방과후/복지","장학금/생기부","진로/자공고/자율학습","출결/생활지도","교내외평가"],"3학년부":["기획","교외평가","교내평가/학력","생활지도/환경/봉사","장학/졸업앨범","학적/방과후","진학/정보"]};

        var systemSettings = systemSettings || { schoolName: "광주제일고등학교", academicYear: 2027, acceptSubmissions: true, submissionStartDate: '2026-10-01', submissionEndDate: '2026-12-31', referenceUrl: 'https://drive.google.com/file/d/1OB8LoOMC6vGXTKyT-BsjiYjJIUsgg3Jz/view?usp=drive_link', subjectOptions: DEFAULT_SUBJECTS.slice(), deptHeadOptions: DEFAULT_DEPT_HEADS.slice(), deptDutyOptions: DEFAULT_DEPT_DUTIES.slice() };

        function esc(v) {
            if (v === null || v === undefined) return '';
            return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        }

        // '○○고등학교' -> {stem:'○○고등', suffix:'학교'} / '○○중' -> {stem:'○○중', suffix:'학교'}
        function schoolParts(rawName) {
            const name = String(rawName || '').trim();
            if (/고등학교$/.test(name)) return { stem: name.replace(/학교$/, ''), suffix: '학교' };
            if (/중학교$/.test(name)) return { stem: name.replace(/학교$/, ''), suffix: '학교' };
            if (/고$/.test(name)) return { stem: name + '등', suffix: '학교' };
            if (/중$/.test(name)) return { stem: name, suffix: '학교' };
            return { stem: name, suffix: '' };
        }
        window.schoolParts = schoolParts;

        // 머리말용 줄임 학교명: 광주제일고등학교 → 광주제일고
        function shortSchoolName(rawName) {
            return String(rawName || '').trim().replace(/고등학교$/, '고').replace(/중학교$/, '중');
        }

        function isConfigured() { return !!(API_URL && API_URL.indexOf('/exec') > -1); }
        // 제출코드는 조사 학년도와 같다. 서버에서 받은 학년도를 그대로 보낸다.
        function submitCode() { return String(systemSettings.academicYear || ''); }

        var NETWORK_HINT = '서버에 연결하지 못했습니다. 다음을 확인하세요.\n① 웹 앱 배포 시 [액세스 권한: 모든 사용자] 인지\n② API_URL 이 /exec 로 끝나는 최신 배포 주소인지\n③ 학교 네트워크에서 script.google.com 이 차단되지 않았는지';

        async function apiFetch(url, options) {
            let res;
            try { res = await fetch(url, options); } catch (e) { throw new Error(NETWORK_HINT); }
            if (!res.ok) throw new Error(`서버 응답 오류 (HTTP ${res.status})`);
            let data;
            try { data = await res.json(); } catch (e) { throw new Error('서버가 JSON 이 아닌 응답을 보냈습니다. 배포 접근권한이 [모든 사용자] 인지 확인하세요.'); }
            if (!data.ok) throw new Error(data.error || '알 수 없는 서버 오류');
            return data;
        }

        async function apiGet(action, params) {
            if (!isConfigured()) throw new Error('API_URL 이 설정되지 않았습니다.');
            const qs = new URLSearchParams(Object.assign({ action }, params || {}));
            return apiFetch(`${API_URL}?${qs.toString()}`, { method: 'GET', redirect: 'follow' });
        }

        async function apiPost(action, payload) {
            if (!isConfigured()) throw new Error('API_URL 이 설정되지 않았습니다.');
            return apiFetch(API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action }, payload || {})) });
        }

        function showConnBanner(type, message) {
            const el = document.getElementById('connBanner');
            if (!el) return;
            const styles = { error:'background:#FFF2F1;border-color:#FFD5D2;color:#B3261E', warn:'background:#FFF7E8;border-color:#FFE2AD;color:#8A5A00', info:'background:#EAF9EE;border-color:#BEEACB;color:#1F7A3B' };
            const icons = { error:'fa-circle-exclamation', warn:'fa-triangle-exclamation', info:'fa-circle-check' };
            el.style.cssText = `margin-top:12px;border-radius:14px;padding:12px 14px;font-size:12.5px;font-weight:600;border:1px solid transparent;line-height:1.6;${styles[type]||styles.info}`;
            el.innerHTML = `<i class="fa-solid ${icons[type]||icons.info}" style="margin-right:6px;"></i>${esc(message).replace(/\n/g,'<br>')}`;
            el.dataset.type = type;
            el.classList.remove('hidden');
        }
        function hideConnBanner() { const el = document.getElementById('connBanner'); if (el) el.classList.add('hidden'); }

        var displayClockTimer = null;
        function startDisplayClock() {
            if (displayClockTimer !== null) clearTimeout(displayClockTimer);
            const now = new Date();
            const today = document.getElementById('displayTodayDate');
            if (today) {
                const date = now.toLocaleDateString('ko-KR', {timeZone:'Asia/Seoul', year:'numeric', month:'long', day:'numeric'});
                const time = now.toLocaleTimeString('en-GB', {timeZone:'Asia/Seoul', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
                today.textContent = `${date} ${time}`;
            }
            renderSubmissionPeriod(); // 화면을 켜 둔 채 자정을 넘겨도 마감 표시가 바뀌게 한다.
            displayClockTimer = setTimeout(startDisplayClock, 60000 - Date.now() % 60000 + 20);
        }

        async function initApp() {
            loadCachedSettings();
            applySettingsToUI();
            initAccessibility();
            syncSubmissionState();
            startDisplayClock();
            if (!isConfigured()) { showConnBanner('error','구글 시트 연동이 설정되지 않았습니다. 상단의 API_URL 을 입력해 주세요.'); return; }
            const savedAdminKey = IS_ADMIN_PAGE ? readAdminSession() : '';
            if (savedAdminKey && await restoreAdminSession(savedAdminKey)) return;
            try {
                const data = await apiGet('config');
                applyServerConfig(data.config);
                if (!isSubmissionOpen()) { showConnBanner('warn','현재는 제출 접수 기간이 아닙니다. 교감 선생님께 문의하세요.'); setFormEnabled(false); }
                else hideConnBanner();
            } catch (err) { showConnBanner('error', `서버 설정을 불러오지 못했습니다: ${err.message}`); }
            // support.js 가 화면을 그린 뒤 이 파일을 한 번 더 실행해 activeModal 같은 상태가 초기화되므로,
            // 비밀번호 창은 동기 구간이 아니라 설정을 받아 온 뒤에 연다.
            if (IS_ADMIN_PAGE) switchTab('admin');
        }
        window.initApp = initApp;

        function applyServerConfig(config) {
            if (!config) return;
            systemSettings = Object.assign({}, systemSettings, config);
            if (!systemSettings.deptHeadOptions || !systemSettings.deptHeadOptions.length) systemSettings.deptHeadOptions = DEFAULT_DEPT_HEADS.slice();
            if (!systemSettings.deptDutyOptions || !systemSettings.deptDutyOptions.length) systemSettings.deptDutyOptions = DEFAULT_DEPT_DUTIES.slice();
            try { localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(systemSettings)); } catch (e) {}
            applySettingsToUI();
            updateAcceptToggleUI();
            syncSubmissionState();
        }

        function loadCachedSettings() {
            try { const cached = localStorage.getItem(SETTINGS_CACHE_KEY); if (cached) systemSettings = Object.assign({}, systemSettings, JSON.parse(cached)); } catch (e) {}
        }

        // 실제 접수 여부는 서버가 제출 기간(한국 시간)까지 따져 알려 준다. 이전 서버는 이 값이 없어 접수 버튼 값만 쓴다.
        function isSubmissionOpen() {
            return systemSettings.submissionOpen === undefined ? systemSettings.acceptSubmissions : systemSettings.submissionOpen;
        }

        function syncSubmissionState() {
            setFormEnabled((adminEntry || isSubmissionOpen()) && !isSubmitting);
        }

        function setFormEnabled(enabled) { const btn = document.getElementById('submitBtn'); if (btn) btn.disabled = !enabled; }

        async function refreshFromSheet(silent) {
            if (!isAdminAuthenticated || !adminKey) return;
            const session = adminSessionVersion;
            const icon = document.getElementById('refreshIcon');
            if (icon) icon.classList.add('fa-spin');
            try {
                const data = await apiPost('list', { adminKey });
                if (!isAdminAuthenticated || session !== adminSessionVersion) return;
                teacherRows = withSubmitOrder(data.rows);
                applyServerConfig(data.config);
                renderTeacherTable();
                const label = document.getElementById('lastSyncLabel');
                if (label) label.innerText = `(최종 동기화 ${new Date().toLocaleTimeString('ko-KR')})`;
                if (!silent) showToast(`구글 시트에서 ${teacherRows.length}건을 불러왔습니다.`);
            } catch (err) { showToast(`시트 조회 실패: ${err.message}`); }
            finally { if (icon) icon.classList.remove('fa-spin'); }
        }

        function openSheetInBrowser() {
            if (!SHEET_URL) { showToast('SHEET_URL 이 비어 있습니다.'); return; }
            window.open(SHEET_URL, '_blank');
        }

        function formatPeriodDate(value) {
            const match = String(value || '').trim().match(/^(\d{4}|\d{2})-(\d{2})-(\d{2})$/);
            if (!match) return '00-00-00';
            const year = match[1].length === 4 ? Number(match[1]) : 2000 + Number(match[1]);
            const date = new Date(Date.UTC(year, Number(match[2]) - 1, Number(match[3])));
            if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== Number(match[2]) || date.getUTCDate() !== Number(match[3])) return '00-00-00';
            return match[1].slice(-2) + '-' + match[2] + '-' + match[3];
        }

        // 종료일 당일까지는 제출할 수 있으므로 한국 시간으로 종료일 다음 날부터 마감으로 본다(서버 isOpen_ 과 같은 규칙).
        function isPastSubmissionEnd(now) {
            const end = String(systemSettings.submissionEndDate || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return false;
            const today = now.toLocaleDateString('en-CA', {timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit'});
            return today > end;
        }

        // '제출 기간' 글자: 종료일까지 파란색, 지나면 빨간색 + '제출 마감'
        function renderSubmissionPeriod() {
            const period = document.getElementById('displaySubmissionPeriod');
            if (period) period.textContent = `${formatPeriodDate(systemSettings.submissionStartDate)} ~ ${formatPeriodDate(systemSettings.submissionEndDate)}`;
            const past = isPastSubmissionEnd(new Date());
            const label = document.getElementById('submissionPeriodLabel');
            if (label) label.style.color = past ? '#D70015' : '#0066CC';
            const closed = document.getElementById('submissionClosedLabel');
            if (closed) closed.classList.toggle('hidden', !past);
        }

        function applySettingsToUI() {
            renderSubmissionPeriod();
            const refLink = document.getElementById('referenceLink');
            if (refLink) {
                const refUrl = String(systemSettings.referenceUrl || '').trim();
                if (/^https:\/\//.test(refUrl)) { refLink.href = refUrl; refLink.classList.remove('hidden'); }
                else refLink.classList.add('hidden');
                const refLabel = document.getElementById('referenceLinkLabel');
                if (refLabel) refLabel.textContent = `참고: ${systemSettings.academicYear}학년도 업무 분장(안)`;
            }
            const headerTitle = document.getElementById('displayHeaderTitle');
            const headerSub = document.getElementById('displayHeaderSub');
            const formTitle = document.getElementById('displayFormTitle');
            const formSchool = document.getElementById('displayFormSchool');
            const historyTitle = document.getElementById('displayHistoryTitle');
            const adminBoardTitle = document.getElementById('displayAdminBoardTitle');
            const recipient = document.getElementById('displayRecipient');
            const pageTitle = `${shortSchoolName(systemSettings.schoolName)} 업무 분장 희망원 제출${IS_ADMIN_PAGE ? ' 현황' : ''}`;
            if (headerTitle) headerTitle.innerText = pageTitle;
            document.title = pageTitle;
            if (headerSub) headerSub.innerText = `${systemSettings.academicYear}학년도 공정하고 합리적인 업무 배정을 위한 안내`;
            if (formTitle) formTitle.innerText = `${systemSettings.academicYear}학년도 업무 분장 희망원`;
            const sp = schoolParts(systemSettings.schoolName);
            const fullSchoolName = sp.stem + sp.suffix;
            if (formSchool) formSchool.innerText = fullSchoolName;
            applyTransferYearToHistory();
            if (adminBoardTitle) { const span = adminBoardTitle.querySelector('span:last-child'); if (span) span.innerText = `${systemSettings.academicYear}학년도 업무 분장 희망원 제출 현황`; }
            if (recipient) recipient.innerText = `${fullSchoolName}장 귀하`;

            const subjectSelect = document.getElementById('teacherSubject');
            if (subjectSelect) {
                const current = subjectSelect.value;
                const options = Array.isArray(systemSettings.subjectOptions) && systemSettings.subjectOptions.length
                    ? systemSettings.subjectOptions : DEFAULT_SUBJECTS;
                subjectSelect.innerHTML = '<option value="">선택하세요</option>';
                [...new Set(options)].forEach(option => {
                    subjectSelect.add(new Option(option, option));
                });
                // 기존 제출값은 조회 시 표시하되, 현재 목록에서 다시 선택하도록 안내합니다.
                if (current && !options.includes(current)) {
                    const legacy = new Option(current + ' (현재 목록에 없음)', current);
                    legacy.disabled = true; subjectSelect.add(legacy);
                }
                subjectSelect.value = current;
            }
            ['deptHead1','deptHead2','deptHead3'].forEach(id => {
                const select = document.getElementById(id);
                if (!select) return;
                const curVal = select.value;
                select.innerHTML = '<option value="">선택하세요</option>';
                systemSettings.deptHeadOptions.forEach(opt => select.innerHTML += `<option value="${esc(opt)}">${esc(opt)}</option>`);
                if (curVal) select.value = curVal;
            });
            const deptList = [...new Set(systemSettings.deptDutyOptions.map(opt => String(opt).trim()).filter(Boolean))];
            ['deptDuty1','deptDuty2','deptDuty3'].forEach(id => {
                const select = document.getElementById(id);
                if (!select) return;
                const curVal = select.value;
                select.innerHTML = '<option value="">선택하세요</option>';
                deptList.forEach(opt => select.innerHTML += `<option value="${esc(opt)}">${esc(opt)}</option>`);
                if (curVal) select.value = curVal;
                updateDeptTaskOptions(id);
            });
            renderHistoryInputRows(systemSettings.academicYear);
            calcServiceYears();
            // 교육 경력도 근속 경력과 같은 기준일(조사 학년도 2월 말일)로 적는다. 예: 27.02.28.
            const eduBasis = document.getElementById('eduCareerBasis');
            if (eduBasis) {
                const base = serviceYearsBaseDate(Number(systemSettings.academicYear) || new Date().getFullYear() + 1);
                eduBasis.innerText = `${String(base.getFullYear()).slice(-2)}.02.${base.getDate()}.`;
            }
            checkDuplicatePreferences();
        }

        // 교사용 주소에서는 교사 화면만, 교감용 주소(?admin)에서는 인증 전 잠금 화면 / 인증 후 현황판만 보인다.
        // 교감용 인증 전에는 잠금 화면의 비밀번호 칸에 바로 커서를 둔다(별도 창 없음).
        function switchTab(tab) {
            const showAdmin = IS_ADMIN_PAGE && isAdminAuthenticated;
            const showEntry = showAdmin && !!adminEntry;
            document.documentElement.classList.toggle('admin-entry', showEntry);
            document.getElementById('teacherView').classList.toggle('hidden', IS_ADMIN_PAGE && !showEntry);
            document.getElementById('adminView').classList.toggle('hidden', !showAdmin || showEntry);
            document.getElementById('adminLockedView').classList.toggle('hidden', !IS_ADMIN_PAGE || showAdmin);
            if (showAdmin) renderTeacherTable();
            else if (IS_ADMIN_PAGE) document.getElementById('adminPasswordInput').focus();
            window.scrollTo(0,0);
        }

        // 새로고침해도 다시 묻지 않도록 비밀번호를 이 탭의 sessionStorage 에만 둔다. 탭을 닫거나 '화면 닫기'를 누르면 지워지고,
        // 브라우저가 닫힌 탭을 복원해도 마지막 사용 후 8시간이 지났으면 쓰지 않는다.
        var ADMIN_SESSION_KEY = 'duty_survey_admin_session';
        var ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
        function saveAdminSession(key) {
            try { sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ key, at: Date.now() })); } catch (e) {}
        }
        function clearAdminSession() {
            try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) {}
        }
        function readAdminSession() {
            try {
                const saved = JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null');
                if (saved && saved.key && Date.now() - saved.at < ADMIN_SESSION_MS) return saved.key;
            } catch (e) {}
            clearAdminSession();
            return '';
        }

        // 비밀번호를 서버에서 확인하고 현황판을 연다. 기다리는 사이 다른 로그인·닫기가 있었으면 false.
        async function enterAdmin(key) {
            const session = ++adminSessionVersion;
            const data = await apiPost('list', { adminKey: key });
            if (session !== adminSessionVersion) return false;
            adminKey = key; isAdminAuthenticated = true;
            saveAdminSession(key);
            teacherRows = withSubmitOrder(data.rows);
            applyServerConfig(data.config);
            document.getElementById('adminPasswordInput').value = '';
            switchTab('admin');
            const label = document.getElementById('lastSyncLabel');
            if (label) label.innerText = `(최종 동기화 ${new Date().toLocaleTimeString('ko-KR')})`;
            return true;
        }

        // 새로고침 뒤 저장된 비밀번호로 다시 연다. 비밀번호가 바뀌었으면 지우고, 연결 문제면 남겨 두어 새로고침으로 다시 시도하게 한다.
        async function restoreAdminSession(key) {
            const btn = document.getElementById('adminAuthSubmitBtn');
            if (btn) { btn.disabled = true; btn.innerText = '불러오는 중...'; }
            try { return await enterAdmin(key); }
            catch (err) {
                if (/비밀번호/.test(err.message)) clearAdminSession();
                showToast(err.message);
                return false;
            }
            finally { if (btn) { btn.disabled = false; btn.innerText = '확인 및 입장'; } }
        }

        async function handleAdminAuth(e) {
            e.preventDefault();
            if (!validateRequiredFields(document.getElementById('adminPasswordInput').form)) return;
            const input = document.getElementById('adminPasswordInput').value;
            const btn = document.getElementById('adminAuthSubmitBtn');
            if (!isConfigured()) { showToast('구글 시트 연동이 설정되지 않았습니다.'); return; }
            if (btn) { btn.disabled = true; btn.innerText = '확인 중...'; }
            try {
                if (await enterAdmin(input)) showToast(`인증되었습니다. 제출 ${teacherRows.length}건을 불러왔습니다.`);
            } catch (err) { showToast(err.message); const pw = document.getElementById('adminPasswordInput'); pw.focus(); pw.select(); }
            finally { if (btn) { btn.disabled = false; btn.innerText = '확인 및 입장'; } }
        }


        function lockAdminView() {
            adminSessionVersion++;
            clearAdminSession();
            leaveAdminEntry();
            isAdminAuthenticated = false; adminKey = ''; teacherRows = []; currentDetailId = null;
            ['settingsModal','detailModal'].forEach(id => closeModal(id));
            ['masterTableBody','deptHeadApplicantList','homeroomApplicantGroupList','detailModalBody'].forEach(id => {
                const el = document.getElementById(id); if (el) el.replaceChildren();
            });
            ['adminPasswordInput','settingAdminPassword','searchInput'].forEach(id => {
                const el = document.getElementById(id); if (el) el.value = '';
            });
            ['kpiTotal','kpiDeptHead','kpiHomeroom','kpiNonHomeroom'].forEach(id => {
                const el = document.getElementById(id); if (el) el.innerText = '0 명';
            });
            const title = document.getElementById('detailTeacherTitle'); if (title) title.innerText = '선생님 희망원 상세 내역';
            const sync = document.getElementById('lastSyncLabel'); if (sync) sync.innerText = '';
            switchTab('locked');
            showToast("관리자 화면을 닫았습니다.");
        }

        function updateAcceptToggleUI() {
            const btn = document.getElementById('acceptToggleBtn');
            if (!btn) return;
            if (systemSettings.acceptSubmissions && !isSubmissionOpen()) { btn.style.background = '#FF9500'; btn.style.color = '#2E1A00'; btn.innerText = '제출 기간 아님 · 자동 마감 (기간은 설정에서 변경)'; }
            else if (systemSettings.acceptSubmissions) { btn.style.background = T.green; btn.style.color = '#00390D'; btn.innerText = '접수중 (클릭 시 마감)'; }
            else { btn.style.background = T.red; btn.style.color = '#3D0300'; btn.innerText = '마감됨 (클릭 시 재개)'; }
        }

        async function toggleAcceptSubmissions() {
            if (!isAdminAuthenticated) return;
            const next = !systemSettings.acceptSubmissions;
            if (!confirm(next ? '선생님 제출 접수를 다시 시작할까요?' : '선생님 제출 접수를 마감할까요?')) return;
            try {
                const data = await apiPost('saveConfig', { adminKey, config: { acceptSubmissions: next } });
                applyServerConfig(data.config);
                showToast(!next ? '제출 접수를 마감했습니다.' : isSubmissionOpen() ? '제출 접수를 재개했습니다.' : '제출 기간이 아니어서 아직 접수되지 않습니다. 설정에서 제출 기간을 바꿔 주세요.');
            } catch (err) { showToast(`설정 변경 실패: ${err.message}`); }
        }

        function openSettingsModal() {
            document.getElementById('settingSchoolName').value = systemSettings.schoolName;
            document.getElementById('settingAcademicYear').value = systemSettings.academicYear;
            document.getElementById('settingSubmissionStart').value = systemSettings.submissionStartDate || '';
            document.getElementById('settingSubmissionEnd').value = systemSettings.submissionEndDate || '';
            pendingReferenceFileId = undefined;
            renderReferenceCurrent(systemSettings.referenceName || (systemSettings.referenceUrl ? '이전에 연결한 파일 (이름 미확인)' : '연결 안 함'));
            document.getElementById('referenceResults').innerHTML = '';
            const refSearch = document.getElementById('referenceSearch');
            refSearch.value = '';
            // 검색칸에서 Enter 를 누르면 설정 저장 대신 검색한다.
            refSearch.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); searchReferenceFiles(); } };
            document.getElementById('settingAdminPassword').value = adminKey;
            document.getElementById('settingDeptHeadText').value = systemSettings.deptHeadOptions.join('\n');
            const taskMap = deptTaskMap();
            const deptNames = [...new Set(systemSettings.deptDutyOptions.map(opt => String(opt).trim()).filter(Boolean))];
            document.getElementById('settingDeptEditor').innerHTML = '';
            deptNames.forEach(name => addSettingDeptRow(name, taskMap[name] || []));
            openModal('settingsModal');
        }

        // 설정 창의 부서 카드 한 개: 부서 이름 + 업무(한 줄에 하나) + 삭제
        function addSettingDeptRow(name, tasks) {
            const box = document.getElementById('settingDeptEditor');
            if (!box) return;
            const isNew = name === undefined;
            const row = document.createElement('div');
            row.className = 'setting-dept-row';
            row.style.cssText = 'background:#F2F2F7; border-radius:12px; padding:10px; display:flex; flex-direction:column; gap:8px;';
            row.innerHTML = `
                <div style="display:flex; gap:8px; align-items:center;">
                    <input type="text" class="setting-dept-name" aria-label="부서 이름" placeholder="부서 이름 (예: 교무기획부)" value="${esc(name || '')}" style="flex:1; min-width:0; padding:9px 12px; border-radius:10px; border:none; background:#fff; font-size:13px; font-weight:600;">
                    <button type="button" aria-label="이 부서 삭제" data-onclick="this.closest('.setting-dept-row').remove()" style="flex-shrink:0; padding:8px 12px; border-radius:10px; border:none; background:#FFE5E5; color:#FF3B30; font-size:11.5px; font-weight:700; cursor:pointer;">삭제</button>
                </div>
                <textarea class="setting-dept-tasks" rows="3" aria-label="부서별 담당 업무 (한 줄에 하나)" placeholder="담당 업무를 한 줄에 하나씩 입력하세요" style="width:100%; padding:9px 12px; border-radius:10px; border:none; background:#fff; font-size:12px; font-family:monospace; resize:vertical;">${esc((tasks || []).join('\n'))}</textarea>`;
            box.appendChild(row);
            if (isNew) { row.querySelector('.setting-dept-name').focus(); row.scrollIntoView({ block: 'nearest' }); }
        }
        window.addSettingDeptRow = addSettingDeptRow;

        // 부서 카드들을 { names: [...], tasks: {부서: [...]} } 로 모은다. 잘못된 입력은 Error 로 알린다.
        function collectSettingDepts() {
            const names = [];
            const tasks = {};
            document.querySelectorAll('#settingDeptEditor .setting-dept-row').forEach(row => {
                const name = row.querySelector('.setting-dept-name').value.trim();
                const list = [...new Set(row.querySelector('.setting-dept-tasks').value.split('\n').map(s => s.trim()).filter(Boolean))];
                if (!name) {
                    if (list.length) throw new Error('업무가 입력된 부서 중 이름이 비어 있는 부서가 있습니다.');
                    return; // 이름·업무 모두 빈 카드는 무시
                }
                if (names.includes(name)) throw new Error(`'${name}' 부서가 두 번 입력되었습니다.`);
                names.push(name);
                tasks[name] = list;
            });
            if (!names.length) throw new Error('행정 부서를 하나 이상 입력해 주세요.');
            return { names, tasks };
        }
        function closeSettingsModal() { closeModal('settingsModal'); }

        // 참고 업무분장 파일: undefined = 바꾸지 않음, '' = 링크 숨김, 그 밖 = 고른 드라이브 파일 ID
        var pendingReferenceFileId;
        function renderReferenceCurrent(text) {
            const el = document.getElementById('referenceCurrent');
            if (el) el.textContent = text;
        }
        async function searchReferenceFiles() {
            const box = document.getElementById('referenceResults');
            const keyword = document.getElementById('referenceSearch').value.trim();
            const note = (msg, color) => `<p class="readable-caption" style="font-size:12px; color:${color || '#6E6E73'}; margin:4px 0;">${esc(msg)}</p>`;
            box.innerHTML = note('드라이브에서 찾는 중...');
            try {
                const data = await apiPost('listDriveFiles', { adminKey, keyword });
                const files = data.files || [];
                if (!files.length) { box.innerHTML = note(keyword ? `'${keyword}'(이)가 들어간 공유 파일이 없습니다.` : '최근 1년 안에 수정한 공유 파일이 없습니다. 파일 이름으로 검색해 보세요.'); return; }
                box.innerHTML = files.map(f => `<button type="button" class="reference-file-option" data-file-id="${esc(f.id)}" data-file-name="${esc(f.name)}" data-onclick="pickReferenceFile(this)" style="text-align:left; display:flex; flex-direction:column; align-items:flex-start; gap:2px; padding:10px 12px; border-radius:10px; border:1px solid #E5E5EA; background:#fff; cursor:pointer;"><strong style="font-size:13px; color:#1C1C1E;">${esc(f.name)}</strong><span class="readable-caption" style="font-size:11px; color:#6E6E73; font-weight:500;">${esc(f.sharing)} · 수정 ${esc(f.updated)}</span></button>`).join('');
            } catch (err) { box.innerHTML = note(`검색 실패: ${err.message}`, '#B3261E'); }
        }
        function pickReferenceFile(btn) {
            pendingReferenceFileId = btn.dataset.fileId;
            renderReferenceCurrent(`${btn.dataset.fileName} (저장하면 적용됩니다)`);
            document.querySelectorAll('#referenceResults .reference-file-option').forEach(b => { b.style.borderColor = b === btn ? '#007AFF' : '#E5E5EA'; b.style.background = b === btn ? '#EAF2FF' : '#fff'; });
        }
        function clearReferenceFile() {
            pendingReferenceFileId = '';
            renderReferenceCurrent('연결 안 함 (저장하면 선생님 화면의 참고 링크를 숨깁니다)');
            document.querySelectorAll('#referenceResults .reference-file-option').forEach(b => { b.style.borderColor = '#E5E5EA'; b.style.background = '#fff'; });
        }
        window.searchReferenceFiles = searchReferenceFiles;
        window.pickReferenceFile = pickReferenceFile;
        window.clearReferenceFile = clearReferenceFile;

        async function handleSaveSettings(e) {
            e.preventDefault();
            if (!validateRequiredFields(document.getElementById('settingSchoolName').form)) return;
            const newPassword = document.getElementById('settingAdminPassword').value.trim();
            const dhLines = document.getElementById('settingDeptHeadText').value.split('\n').map(s=>s.trim()).filter(Boolean);
            let depts;
            try { depts = collectSettingDepts(); } catch (err) { showToast(err.message); return; }
            const payload = { schoolName: document.getElementById('settingSchoolName').value.trim(), academicYear: parseInt(document.getElementById('settingAcademicYear').value,10) || 2027 };
            if (newPassword) payload.adminPassword = newPassword;
            if (dhLines.length) payload.deptHeadOptions = dhLines;
            payload.deptDutyOptions = depts.names;
            payload.deptDutyTasks = depts.tasks;
            payload.submissionStartDate = document.getElementById('settingSubmissionStart').value;
            payload.submissionEndDate = document.getElementById('settingSubmissionEnd').value;
            if (pendingReferenceFileId !== undefined) payload.referenceFileId = pendingReferenceFileId;
            if (payload.submissionStartDate > payload.submissionEndDate) { showToast('제출 기간의 시작일이 종료일보다 늦습니다.'); return; }
            const prevYear = Number(systemSettings.academicYear);
            if (payload.academicYear !== prevYear && !confirm(`조사 학년도를 ${prevYear} → ${payload.academicYear}(으)로 바꿉니다.\n\n지금까지의 제출 내역은 '제출_${prevYear}' 시트로 옮겨 보관하고, 제출 목록은 비운 상태로 새로 시작합니다.\n\n계속할까요?`)) return;
            const btn = document.getElementById('settingsSaveBtn');
            if (btn) { btn.disabled = true; btn.innerText = '저장 중...'; }
            try {
                const data = await apiPost('saveConfig', { adminKey, config: payload });
                if (newPassword) { adminKey = newPassword; saveAdminSession(newPassword); }
                applyServerConfig(data.config);
                renderTeacherTable();
                closeSettingsModal();
                const moved = data.archived && data.archived.count;
                showToast(moved ? `설정을 저장했습니다. 지난 제출 ${moved}건은 '${data.archived.sheet}' 시트로 옮겼습니다.` : '설정이 구글 시트에 저장되었습니다.');
                if (data.archived) await refreshFromSheet(true);
            } catch (err) { showToast(`설정 저장 실패: ${err.message}`); }
            finally { if (btn) { btn.disabled = false; btn.innerText = '저장하기'; } }
        }

        function historyDutyExample() {
            return 'OO부 OO / 휴직';
        }

        var lastRenderedHistoryYear = null;
        function renderHistoryInputRows(targetYear, force) {
            const tbody = document.getElementById('historyTableBody');
            if (!tbody) return;
            if (!force && lastRenderedHistoryYear === targetYear) return;
            lastRenderedHistoryYear = targetYear;
            let html = '';
            for (let y = targetYear - 1; y >= targetYear - 4; y--) {
                html += `
                <tr id="historyRow${y}" style="border-bottom:1px solid ${T.sep};">
                    <td style="padding:12px 10px;text-align:center;font-weight:700;color:${T.text};background:#DCE6F1;border-radius:10px 0 0 10px;width:88px;">${y}</td>
                    <td style="padding:10px 8px;"><input type="text" id="historyDuty${y}" autocomplete="off" aria-label="${y}학년도 담당 업무" placeholder="${historyDutyExample(y, targetYear)}" style="width:100%;padding:9px 12px;border-radius:10px;border:none;background:${T.fill};font-size:13px;"></td>
                </tr>`;
            }
            tbody.innerHTML = html;
            applyTransferYearToHistory();
        }

        // 수정용 비밀번호는 새로 정할 때 숫자만 받는다. 불러오기로 채운 기존 비밀번호(영문 포함 가능)는
        // 입력 이벤트가 없으므로 그대로 남고, 서버도 기존 비밀번호와 일치하면 받아 준다.
        function keepDigits(el) {
            if (el && /\D/.test(el.value)) el.value = el.value.replace(/\D/g, '');
        }
        window.keepDigits = keepDigits;

        function normalizeEduCareer(el) {
            if (el) el.value = el.value.replace(/,/g, '.');
        }
        window.normalizeEduCareer = normalizeEduCareer;

        function maskYMD(el) {
            if (!el) return;
            const raw = String(el.value || '');
            const short = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw.slice(2) : raw;
            let d = short.replace(/\D/g, '').slice(0, 6);
            let out = d.slice(0, 2);
            if (d.length > 2) out += '-' + d.slice(2, 4);
            if (d.length > 4) out += '-' + d.slice(4, 6);
            el.value = out;
            validateDateField(el);
        }
        window.maskYMD = maskYMD;

        // allowFuture=true 이면 전입일처럼 미래(전입 예정) 연도를 허용해 2000년대로 우선 판정
        function parseYMD(v, allowFuture) {
            const d = String(v || '').replace(/\D/g, '');
            if (d.length !== 6) return null;
            const yy = parseInt(d.slice(0, 2), 10);
            const mm = parseInt(d.slice(2, 4), 10);
            const dd = parseInt(d.slice(4, 6), 10);
            if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
            let year;
            if (allowFuture) {
                const limit = (systemSettings.academicYear || new Date().getFullYear() + 1) + 1;
                year = (2000 + yy <= limit) ? 2000 + yy : 1900 + yy;
            } else {
                const curYY = new Date().getFullYear() % 100;
                year = yy <= curYY ? 2000 + yy : 1900 + yy;
            }
            const date = new Date(year, mm - 1, dd);
            if (date.getFullYear() !== year || date.getMonth() !== mm - 1 || date.getDate() !== dd) return null;
            return date;
        }

        function validateDateField(el) {
            if (!el) return true;
            const transfer = el.id === 'transferDate';
            const date = parseYMD(el.value, transfer);
            let message = '';
            if (el.value && !date) message = '실제 존재하는 날짜를 YY-MM-DD 형식으로 입력해 주세요.';
            if (date && !transfer && date > new Date()) message = '생년월일은 오늘 이후의 날짜일 수 없습니다.';
            el.setCustomValidity(message);
            if (message) el.setAttribute('aria-invalid','true'); else el.removeAttribute('aria-invalid');
            return !message;
        }
        function validateFormDates() {
            for (const id of ['transferDate','birthDate']) {
                const el = document.getElementById(id);
                maskYMD(el);
                if (!el.value.trim()) { el.setCustomValidity('날짜를 입력해 주세요.'); el.setAttribute('aria-invalid','true'); el.focus(); el.reportValidity(); return false; }
                if (!validateDateField(el)) { el.focus(); el.reportValidity(); return false; }
            }
            return true;
        }

        function calcAge() {
            const bd = document.getElementById('birthDate');
            const ageEl = document.getElementById('teacherAge');
            if (!bd || !ageEl) return;
            const b = parseYMD(bd.value);
            if (!b) { ageEl.value = ''; return; }
            const now = new Date();
            let age = now.getFullYear() - b.getFullYear();
            const m = now.getMonth() - b.getMonth();
            if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
            ageEl.value = age >= 0 && age < 130 ? age : '';
        }
        window.calcAge = calcAge;

        function getTransferYear() {
            const el = document.getElementById('transferDate');
            const d = parseYMD(el ? el.value : '', true);
            if (!d) return null;
            // 학년도 기준: 1~2월 전입은 직전 학년도로 간주
            return d.getMonth() + 1 >= 3 ? d.getFullYear() : d.getFullYear() - 1;
        }
        window.getTransferYear = getTransferYear;

        // 근속 경력: 전입일부터 '조사 학년도 2월 말일'(예: 2027학년도 희망원 → 2027-02-28)까지(말일 포함)를 년·개월·일로 세어
        // 년 + (개월 + 일/30)/12 를 소수 둘째 자리로 반올림한다. 전입 예정(기준일 이후)이면 0.00.
        // apps-script/Code.gs.js 의 serviceYears_ 와 같은 규칙이다.
        function serviceYearsBaseDate(academicYear) {
            return new Date(academicYear, 2, 0);
        }
        function computeServiceYears(start, base) {
            const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
            if (start >= end) return '0.00';
            let y = end.getFullYear() - start.getFullYear();
            let m = end.getMonth() - start.getMonth();
            let d = end.getDate() - start.getDate();
            if (d < 0) { m--; d += new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(); }
            if (m < 0) { y--; m += 12; }
            return (Math.round((y + (m + d / 30) / 12) * 100) / 100).toFixed(2);
        }
        function calcServiceYears() {
            const el = document.getElementById('serviceYears');
            if (!el) return;
            const base = serviceYearsBaseDate(Number(systemSettings.academicYear) || new Date().getFullYear() + 1);
            const start = parseYMD(document.getElementById('transferDate')?.value, true);
            el.value = start ? computeServiceYears(start, base) : '';
        }
        window.calcServiceYears = calcServiceYears;

        function applyTransferYearToHistory() {
            const ty = getTransferYear();
            const targetYear = systemSettings.academicYear;
            const endY = targetYear - 1;
            const startY = ty === null ? targetYear - 4 : Math.max(ty, targetYear - 4);
            const noHistory = ty !== null && ty > endY;
            const label = document.getElementById('displayHistoryRange');
            if (label) label.innerText = noHistory ? '(본교 담당 업무 이력 없음)' : `(${startY} ~ ${endY}학년도)`;

            for (let y = endY; y >= targetYear - 4; y--) {
                const input = document.getElementById(`historyDuty${y}`);
                const row = document.getElementById(`historyRow${y}`);
                if (!input || !row) continue;
                const blocked = ty !== null && y < ty;
                input.disabled = blocked;
                // 본교 재직 학년도는 모두 적어야 한다. 조사 학년도 전입자는 모든 칸이 막히므로 필수가 없다.
                clearRequiredValidation(input);
                input.required = !blocked;
                if (blocked) {
                    input.value = '';
                    input.placeholder = '전입 이전 — 입력 불가';
                    input.style.color = '#AEAEB2';
                    row.style.opacity = '0.5';
                } else {
                    input.placeholder = historyDutyExample(y, targetYear);
                    input.style.color = '#1C1C1E';
                    row.style.opacity = '1';
                }
            }
            const note = document.getElementById('historyTransferNote');
            if (note) {
                note.classList.toggle('hidden', ty === null);
                if (ty === null) { note.innerText = ''; }
                else if (noHistory) { note.innerText = `${ty}학년도 전입 예정이므로 본교 담당 업무 이력이 없습니다.`; }
                else { note.innerText = `${ty}학년도 전입 — ${startY}학년도부터 ${endY}학년도까지 입력할 수 있습니다.`; }
            }
        }
        window.applyTransferYearToHistory = applyTransferYearToHistory;

        function calcBojik() {
            const h = parseFloat(document.getElementById('bojikHigh')?.value) || 0;
            const m = parseFloat(document.getElementById('bojikMiddle')?.value) || 0;
            const totalEl = document.getElementById('bojikTotal');
            if (totalEl) totalEl.value = (h + m).toFixed(2);
        }
        window.calcBojik = calcBojik;

        function getFormValues() {
            const v = id => document.getElementById(id)?.value?.trim?.() ?? document.getElementById(id)?.value ?? '';
            const choices = ['rankChoice1','rankChoice2','rankChoice3'].map(v);
            const rankFor = duty => choices.includes(duty) ? String(choices.indexOf(duty) + 1) : '';
            const year = systemSettings.academicYear;
            const history = [];
            const ty = getTransferYear();
            for (let y = year - 1; y >= year - 4; y--) {
                if (ty !== null && y < ty) continue;
                history.push({ year: y, duty: v(`historyDuty${y}`) });
            }
            return {
                name: v('teacherName'), password: v('teacherPassword'), subject: v('teacherSubject'), transferDate: v('transferDate'),
                serviceYears: v('serviceYears'), birthDate: v('birthDate'), age: v('teacherAge'), note: v('teacherNote'),
                history, eduCareer: v('eduCareer').replace(/,/g, '.'), bojikHigh: v('bojikHigh'), bojikMiddle: v('bojikMiddle'), bojikTotal: v('bojikTotal'),
                rankBujang: rankFor('bujang'), rankDamim: rankFor('damim'), rankBidamim: rankFor('bidamim'),
                deptHead1: v('deptHead1'), deptHead2: v('deptHead2'), deptHead3: v('deptHead3'),
                homeroom1: v('homeroom1'), homeroom2: v('homeroom2'), homeroom3: v('homeroom3'),
                deptDuty1: v('deptDuty1'), deptDuty2: v('deptDuty2'), deptDuty3: v('deptDuty3'),
                deptTask1: v('deptTask1'), deptTask2: v('deptTask2'), deptTask3: v('deptTask3'),
                comments: v('teacherComments')
            };
        }

        var PDF_TOAST = "인쇄 창에서 '대상'을 'PDF로 저장'으로 선택하시면 PDF 파일로 저장됩니다.";

        // 제출 버튼과 같은 입력 검사를 통과해야 출력한다. 접수 기간이 지나도 내용이 다 채워져 있으면 출력할 수 있다.
        function isTeacherFormComplete() {
            return validatePreferencesForSubmit() && validateFormDates() && validateRequiredFields(document.getElementById('teacherForm'));
        }

        function downloadPDF() {
            if (!isTeacherFormComplete()) { showToast('필수 항목을 모두 바르게 입력해야 PDF로 저장하거나 인쇄할 수 있습니다.'); return; }
            printSubmissionSheet(getFormValues(), new Date());
            showToast(PDF_TOAST);
        }

        // 교감 현황판: 선택한 교사의 제출 내용을 교사용과 같은 양식으로 출력한다. 날짜는 제출 일자.
        function downloadDetailPDF(id) {
            const item = teacherRows.find(t => String(t.id) === String(id));
            if (!item) { showToast('출력할 제출 내역을 찾지 못했습니다.'); return; }
            printSubmissionSheet(item, submittedDate(item));
            showToast(PDF_TOAST);
        }
        window.downloadDetailPDF = downloadDetailPDF;

        // 교감 현황판: 현황표에 보이는 순서(검색·정렬 반영)대로 한 사람당 한 장씩 한 번에 출력한다.
        function downloadAllPDF() {
            const rows = visibleTeacherRows();
            if (rows.length === 0) { showToast('출력할 제출 내역이 없습니다.'); return; }
            const year = systemSettings.academicYear || 2027;
            printDocument(`${year}학년도_업무 분장희망원_전체_${rows.length}명`, rows.map(t => submissionSheetHtml(t, submittedDate(t))).join(''));
            showToast(`${rows.length}명의 희망원을 한 사람당 한 장씩 출력합니다. ${PDF_TOAST}`);
        }
        window.downloadAllPDF = downloadAllPDF;

        // 교감 현황판: 손으로 적을 수 있는 빈 희망원 한 장. 날짜도 비워 둔다.
        function downloadBlankPDF() {
            const year = Number(systemSettings.academicYear) || 2027;
            const history = [1,2,3,4].map(n => ({ year: year - n, duty: '' }));
            printDocument(`${year}학년도_업무 분장희망원_빈 양식`, submissionSheetHtml({ history }, null));
            showToast(PDF_TOAST);
        }
        window.downloadBlankPDF = downloadBlankPDF;

        function submittedDate(item) {
            const m = String(item.submittedAt || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
            return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
        }

        // 희망원 한 장(A4)을 만들어 인쇄 창을 연다. date가 없으면 날짜 칸을 비운다. d는 getFormValues() 또는 시트에서 읽은 제출 행.
        function printSubmissionSheet(d, date) {
            const year = systemSettings.academicYear || 2027;
            printDocument(`${d.name||'교사'}_${year}학년도_업무 분장희망원`, submissionSheetHtml(d, date));
        }

        function submissionSheetHtml(d, date) {
            const schoolName = systemSettings.schoolName || '○○고등학교';
            const year = systemSettings.academicYear || 2027;
            const spp = schoolParts(schoolName);
            const schoolLabel = spp.stem + spp.suffix;
            const bd = '1px solid #666';
            // 표 글자·칸 여백: 고려 사항 칸을 3줄로 줄이고 남는 높이를 표에 나눠 A4 한 장을 채운다.
            // cp는 CSS 변수라 고려 사항이 길어 한 장을 넘으면 printDocument가 여백을 줄여 맞춘다.
            const fs = 'font-size:12px;', cp = 'var(--cp,6px)';
            const th = `border:${bd};padding:${cp} 3px;background:#DCE6F1;font-weight:bold;text-align:center;`;
            const td = `border:${bd};padding:${cp} 3px;text-align:center;`;
            const tdl = `border:${bd};padding:${cp} 6px;text-align:left;`;
            let historyHtml = '';
            (d.history||[]).forEach(h => { historyHtml += `<tr><td style="${th}">${h.year}</td><td style="${tdl}">${esc(h.duty)||'&nbsp;'}</td></tr>`; });
            const todayStr = date ? date.toLocaleDateString('ko-KR', { year:'numeric', month:'long', day:'numeric' }) : '&emsp;&emsp;&emsp;년&emsp;&emsp;월&emsp;&emsp;일';
            const or = s => esc(s) || '&nbsp;';

            return `<div class="sheet">
                <div style="text-align:center;margin-bottom:4px;"><h1 style="font-size:20px;font-weight:bold;margin:0;">${year}학년도 업무 분장 희망원</h1></div>
                <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:8px;"><span>${esc(schoolLabel)}</span><span>${todayStr}</span></div>
                <div class="sheet-body">
                <h2 style="font-size:13.5px;font-weight:bold;margin:4px 0 4px;">1. 인적 사항</h2>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <tr><th style="${th}width:12%;">성명</th><th style="${th}width:13%;">발령 (비)교과</th><th style="${th}width:15%;">전입일</th><th style="${th}width:12%;">근속 경력</th><th style="${th}width:15%;">생년월일</th><th style="${th}width:9%;">연령</th><th style="${th}width:24%;">비고</th></tr>
                    <tr><td style="${td}">${or(d.name)}</td><td style="${td}">${or(d.subject)}</td><td style="${td}">${or(d.transferDate)}</td><td style="${td}">${or(d.serviceYears)}</td><td style="${td}">${or(d.birthDate)}</td><td style="${td}">${or(d.age)}</td><td style="${td}">${or(d.note)}</td></tr>
                </table>
                <h2 style="font-size:13.5px;font-weight:bold;margin:12px 0 4px;">2. 경력 사항</h2>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <colgroup><col style="width:25%;"><col style="width:75%;"></colgroup>
                    <tr><th style="${th}" colspan="2">이전 4개년 담당 업무 (본교 재직 기간만 기재)</th></tr>
                    ${historyHtml}
                </table>
                <table style="width:100%;border-collapse:collapse;${fs}margin-top:8px;">
                    <tr><th style="${th}width:25%;">교육 경력</th><th style="${th}" colspan="3">부장 교사 경력</th></tr>
                    <tr><th style="${th}width:25%;">(00.00)</th><th style="${th}width:25%;">고등학교</th><th style="${th}width:25%;">중학교</th><th style="${th}width:25%;">합계</th></tr>
                    <tr><td style="${td}">${or(d.eduCareer)}</td><td style="${td}">${or(d.bojikHigh)}</td><td style="${td}">${or(d.bojikMiddle)}</td><td style="${td}">${or(d.bojikTotal)}</td></tr>
                </table>
                <h2 style="font-size:13.5px;font-weight:bold;margin:12px 0 4px;">3. 업무 분장 희망</h2>
                <p style="${fs}margin:2px 0 3px;font-weight:bold;">업무 희망 순위</p>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <tr><th style="${th}width:14%;">순위</th><th style="${th}">1순위</th><th style="${th}">2순위</th><th style="${th}">3순위</th></tr>
                    <tr><th style="${th}">업무</th>${[1,2,3].map(rank => `<td style="${td}">${or(orderedDutyRanks(d).find(entry => Number(entry.rank) === rank)?.label)}</td>`).join('')}</tr>
                </table>
                <p style="${fs}margin:8px 0 3px;font-weight:bold;">부장 교사 희망</p>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <tr><th style="${th}width:14%;">순위</th><th style="${th}">1순위</th><th style="${th}">2순위</th><th style="${th}">3순위</th></tr>
                    <tr><th style="${th}">희망보직</th><td style="${td}">${or(d.deptHead1)}</td><td style="${td}">${or(d.deptHead2)}</td><td style="${td}">${or(d.deptHead3)}</td></tr>
                </table>
                <p style="${fs}margin:8px 0 3px;font-weight:bold;">담임 희망</p>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <tr><th style="${th}width:14%;">순위</th><th style="${th}">1순위</th><th style="${th}">2순위</th><th style="${th}">3순위</th></tr>
                    <tr><th style="${th}">희망학년</th><td style="${td}">${or(d.homeroom1)}</td><td style="${td}">${or(d.homeroom2)}</td><td style="${td}">${or(d.homeroom3)}</td></tr>
                </table>
                <p style="${fs}margin:8px 0 3px;font-weight:bold;">행정 업무 희망</p>
                <table style="width:100%;border-collapse:collapse;${fs}">
                    <tr><th style="${th}width:13%;" rowspan="2">순위</th><th style="${th}width:14.5%;" colspan="2">1순위</th><th style="${th}width:14.5%;" colspan="2">2순위</th><th style="${th}width:14.5%;" colspan="2">3순위</th></tr>
                    <tr><th style="${th}width:14.5%;">부서</th><th style="${th}width:14.5%;">업무</th><th style="${th}width:14.5%;">부서</th><th style="${th}width:14.5%;">업무</th><th style="${th}width:14.5%;">부서</th><th style="${th}width:14.5%;">업무</th></tr>
                    <tr><th style="${th}">희망업무</th><td style="${td}">${or(d.deptDuty1)}</td><td style="${td}">${or(d.deptTask1)}</td><td style="${td}">${or(d.deptDuty2)}</td><td style="${td}">${or(d.deptTask2)}</td><td style="${td}">${or(d.deptDuty3)}</td><td style="${td}">${or(d.deptTask3)}</td></tr>
                </table>
                <p style="${fs}margin:8px 0 3px;font-weight:bold;">업무 분장 배정 시 고려 사항</p>
                <div style="border:${bd};padding:6px 8px;${fs}line-height:1.4;min-height:calc(4.2em + 14px);white-space:pre-wrap;">${or(d.comments)}</div>
                </div>
                <div class="sheet-foot" style="text-align:center;margin-top:12px;font-size:12px;">
                    <p style="font-weight:bold;">${todayStr}</p>
                    <p style="margin-top:8px;">작성자 : ${date ? or(d.name) : '&emsp;'.repeat(8)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; (인)</p>
                    <p style="margin-top:10px;font-weight:bold;font-size:21px;text-align:left;">${esc(schoolLabel)}장 귀하</p>
                </div></div>`;
        }

        function printDocument(title, bodyHtml) {
            const printCss = `@page{size:A4 portrait;margin:10mm;}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}html,body{width:100%;max-width:100%;overflow-x:hidden;}body{margin:0;font-family:'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo',sans-serif;color:#1e293b;font-size:10px;line-height:1.3;}.sheet{width:100%;max-width:100%;min-height:266mm;display:flex;flex-direction:column;}.sheet+.sheet{break-before:page;page-break-before:always;}.sheet-body{flex:1 1 auto;display:flex;flex-direction:column;gap:2px;min-height:0;}.sheet-foot{flex:0 0 auto;}table{width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;}td,th{vertical-align:middle;word-break:break-all;overflow-wrap:anywhere;}tr,img,table{page-break-inside:avoid;break-inside:avoid;}h1,h2{page-break-after:avoid;}p{margin:0;}`;
            const old = document.getElementById('printFrame'); if (old) old.remove();
            const frame = document.createElement('iframe');
            frame.id = 'printFrame'; frame.setAttribute('aria-hidden','true');
            // 인쇄 영역 너비(190mm)로 배치해야 fitSheetToPage가 실제 줄바꿈대로 높이를 잴 수 있다.
            frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:190mm;height:277mm;border:0;visibility:hidden;';
            document.body.appendChild(frame);
            const doc = frame.contentWindow.document;
            const L = '<', R = '>';
            const fullDoc = L+'!DOCTYPE html'+R + L+'html lang="ko"'+R + L+'head'+R + L+'meta charset="utf-8"'+R
                + L+'title'+R + esc(title) + L+'/title'+R + L+'style'+R + printCss + L+'/style'+R + L+'/head'+R
                + L+'body'+R + bodyHtml + L+'/body'+R + L+'/html'+R;
            doc.open();
            doc.write(fullDoc);
            doc.close();
            const doPrint = () => {
                fitSheetToPage(doc);
                try { frame.contentWindow.focus(); frame.contentWindow.print(); }
                catch (e) { showToast('인쇄 창을 열지 못했습니다. Ctrl+P 로 인쇄해 주세요.'); }
                setTimeout(() => frame.remove(), 60000);
            };
            if (frame.contentWindow.document.readyState === 'complete') setTimeout(doPrint, 250);
            else frame.onload = () => setTimeout(doPrint, 250);
        }

        // 장마다 A4 세로 인쇄 영역(297mm - 위아래 여백 20mm = 277mm)에서 반올림 오차용 2mm를 뺀 높이를 넘으면 그 장의 표 칸 여백을 1px씩 줄인다.
        function fitSheetToPage(doc) {
            const pageHeight = 275 * 96 / 25.4;
            doc.querySelectorAll('.sheet').forEach(sheet => {
                for (let cp = 6; cp >= 2 && sheet.getBoundingClientRect().height > pageHeight; cp--) {
                    sheet.style.setProperty('--cp', (cp - 1) + 'px');
                }
            });
        }

        function deptTaskMap() {
            const tasks = systemSettings.deptDutyTasks;
            return tasks && typeof tasks === 'object' && Object.keys(tasks).length ? tasks : DEFAULT_DEPT_TASKS;
        }

        // 고른 부서의 업무만 담당 희망 업무 목록에 넣는다. 목록에 없는 기존 값(예전 제출)은 지우지 않고 남긴다.
        function updateDeptTaskOptions(deptId, keepValue) {
            const dept = document.getElementById(deptId);
            const task = document.getElementById(deptId.replace('deptDuty', 'deptTask'));
            if (!dept || !task) return;
            const curVal = keepValue !== undefined ? keepValue : task.value;
            const options = dept.value ? (deptTaskMap()[dept.value] || []) : [];
            task.innerHTML = `<option value="">${dept.value ? '선택하세요' : '부서를 먼저 선택하세요'}</option>`;
            options.forEach(opt => task.innerHTML += `<option value="${esc(opt)}">${esc(opt)}</option>`);
            if (curVal && !options.includes(curVal)) task.innerHTML += `<option value="${esc(curVal)}">${esc(curVal)}</option>`;
            task.value = options.includes(curVal) || (curVal && keepValue !== undefined) ? curVal : '';
            task.disabled = !dept.value;
            // 담당 업무도 3순위까지 모두 골라야 한다. 등록된 업무가 없는 부서는 고를 것이 없으므로 제외한다.
            clearRequiredValidation(task);
            task.required = options.length > 0;
            checkDuplicatePreferences();
        }

        // 선생님이 부서를 직접 바꾸면 앞 부서에서 고른 업무는 버린다(새 목록 끝에 붙거나 같은 이름이 저절로 골라지지 않게).
        function changeDeptDuty(deptId) { updateDeptTaskOptions(deptId, ''); }
        window.changeDeptDuty = changeDeptDuty;

        function checkDuplicatePreferences(showPopup, changedId) {
            const groups = [
                { ids:['rankChoice1','rankChoice2','rankChoice3'], warning:'rankDupWarn', message:'업무 희망이 중복되었습니다. 부장·담임·비담임을 각각 다르게 선택해 주세요.' },
                { ids:['deptHead1','deptHead2','deptHead3'], warning:'deptHeadDupWarn', message:'희망 보직이 중복되었습니다. 순위별로 서로 다른 보직을 선택해 주세요.' },
                { ids:['homeroom1','homeroom2','homeroom3'], warning:'homeroomDupWarn', message:'희망 학년이 중복되었습니다. 순위별로 서로 다른 학년을 선택해 주세요.' },
                { ids:['deptTask1','deptTask2','deptTask3'], warning:'deptDutyDupWarn', normalize:(value, el) => value.trim() ? `${document.getElementById(el.id.replace('deptTask','deptDuty'))?.value || ''}|${value.trim().replace(/\s+/g,' ')}` : '', message:'같은 부서의 같은 업무가 중복되었습니다. 순위별로 다른 부서나 업무를 선택해 주세요.' }
            ];
            let firstInvalid = null;
            let changedInvalid = null;
            groups.forEach(group => {
                const controls = group.ids.map(id => document.getElementById(id)).filter(Boolean);
                const key = el => group.normalize ? group.normalize(el.value, el) : el.value;
                const counts = new Map();
                controls.forEach(el => { const value = key(el); if (value) counts.set(value,(counts.get(value)||0)+1); });
                const warning = document.getElementById(group.warning);
                if (warning) warning.classList.add('hidden');
                controls.forEach(el => {
                    const value = key(el);
                    const invalid = !!value && counts.get(value)>1;
                    el.setCustomValidity(invalid ? group.message : '');
                    if (invalid) el.dataset.duplicateMessage = group.message; else delete el.dataset.duplicateMessage;
                    if (invalid) {
                        el.setAttribute('aria-invalid','true');
                        if (!firstInvalid) firstInvalid = el;
                        if (el.id === changedId) changedInvalid = el;
                    } else el.removeAttribute('aria-invalid');
                    const descriptions = new Set((el.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
                    descriptions.add(group.warning);
                    el.setAttribute('aria-describedby',[...descriptions].join(' '));
                });
            });
            if (showPopup) {
                const target = changedId ? changedInvalid : firstInvalid;
                if (target) showDuplicatePopup(target);
            }
            return firstInvalid;
        }
        window.checkDuplicatePreferences = checkDuplicatePreferences;
        window.updateDeptTaskOptions = updateDeptTaskOptions;

        function validatePreferencesForSubmit() {
            const invalid = checkDuplicatePreferences();
            if (!invalid) return true;
            showDuplicatePopup(invalid);
            return false;
        }

        var duplicateFocusTarget = null;
        function showDuplicatePopup(target) {
            const modal = document.getElementById('duplicateWarningModal');
            if (!modal || activeModal === modal) return;
            duplicateFocusTarget = target;
            document.getElementById('duplicateWarningMessage').textContent = target.dataset.duplicateMessage || '순위가 중복되었습니다. 수정해야 제출할 수 있습니다.';
            openModal('duplicateWarningModal');
        }
        function closeDuplicatePopup() {
            closeModal('duplicateWarningModal');
            const target = duplicateFocusTarget; duplicateFocusTarget = null;
            if (target && target.isConnected && target.getClientRects().length) {
                target.focus(); target.scrollIntoView({block:'center',behavior:'auto'});
            }
        }

        function clearRequiredValidation(control) {
            if (control && control.dataset?.requiredValidation) {
                if (control.validationMessage === control.dataset.requiredValidation) control.setCustomValidity('');
                delete control.dataset.requiredValidation;
            }
        }

        function validateRequiredFields(form) {
            if (!form) return false;
            form.querySelectorAll('[required]').forEach(control => {
                clearRequiredValidation(control);
                const value = control.value.trim();
                if (control.id === 'teacherSubject' && control.selectedOptions[0]?.disabled) {
                    control.dataset.requiredValidation = '현재 목록에서 발령 (비)교과를 다시 선택해 주세요.';
                    control.setCustomValidity(control.dataset.requiredValidation);
                }
                let message = !value ? '필수 항목을 입력하거나 선택해 주세요.' : '';
                // data-min-length 는 브라우저 기본 minlength 검사(영어 메시지가 먼저 뜸)를 피하려고 쓴다.
                const minLength = Number(control.dataset.minLength) || control.minLength;
                if (!message && minLength > 0 && value.length < minLength) {
                    message = control.dataset.minMessage || `${minLength}자 이상 입력해 주세요.`;
                }
                if (message && !control.validity.customError) {
                    control.dataset.requiredValidation = message;
                    control.setCustomValidity(message);
                }
            });
            return form.reportValidity();
        }

        async function handleFormSubmit(e) {
            e.preventDefault();
            if (isSubmitting) return;
            if (!isConfigured()) { showConnBanner('error','구글 시트 연동이 설정되지 않아 제출할 수 없습니다.'); return; }
            if (adminEntry) { await saveAdminEntry(); return; }
            if (!isSubmissionOpen()) { syncSubmissionState(); showConnBanner('warn','현재는 제출 접수 기간이 아닙니다. 교감 선생님께 문의하세요.'); return; }
            if (!validatePreferencesForSubmit() || !validateFormDates() || !validateRequiredFields(document.getElementById('teacherForm'))) return;
            const btn = document.getElementById('submitBtn'), label = document.getElementById('submitBtnLabel'), icon = document.getElementById('submitBtnIcon');
            isSubmitting = true; if (btn) btn.disabled = true; if (label) label.innerText = '전송 중...'; if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            try {
                const currentYear = systemSettings.academicYear;
                const latest = await apiGet('config');
                applyServerConfig(latest.config);
                if (!isSubmissionOpen()) { showConnBanner('warn','현재는 제출 접수 기간이 아닙니다. 교감 선생님께 문의하세요.'); return; }
                if (currentYear !== systemSettings.academicYear) { showConnBanner('warn','조사 학년도가 변경되었습니다. 경력 사항을 확인하고 다시 제출해 주세요.'); return; }
                if (!validatePreferencesForSubmit() || !validateFormDates() || !validateRequiredFields(document.getElementById('teacherForm'))) return;
                calcAge(); calcServiceYears(); calcBojik();
                const newSubmission = getFormValues();
                const result = await apiPost('submit', { code: submitCode(), data: newSubmission });
                showConnBanner('info', `${result.message} (제출 일시 ${result.submittedAt}) 창을 닫으셔도 됩니다.`);
                showToast(result.message);
            } catch (err) { showConnBanner('error', `제출에 실패했습니다: ${err.message} — 작성 내용은 화면에 그대로 남아 있습니다.`); showToast(`제출 실패: ${err.message}`); }
            finally { isSubmitting = false; syncSubmissionState(); if (label) label.innerText = '희망원 제출 (구글 시트 전송)'; if (icon) icon.className = 'fa-solid fa-paper-plane'; }
        }

        // ── 교감 직접 입력: 교감용 화면에서 교사용과 같은 양식으로 새로 입력하거나 기존 내역을 고친다. 제출 기간·마감과 관계없다.
        // 불러온 뒤 다시 저장됐는지 서버가 비교하는 값(Code.gs.js submissionVersion_ 과 같은 규칙).
        function submissionVersion(item) { return `${item.submittedAt || ''}|${item.entry || ''}`; }

        // 표시용 짧은 이름: '교감 입력' / '교감 수정'. 본인 제출이면 빈 문자열.
        function entryLabel(item) { return (String(item.entry || '').match(/^교감 (?:입력|수정)/) || [''])[0]; }

        function openAdminEntry(id) {
            if (!isAdminAuthenticated || isSubmitting) return;
            const item = id ? teacherRows.find(t => String(t.id) === String(id)) : null;
            if (id && !item) { showToast('수정할 제출 내역을 찾지 못했습니다. 시트에서 새로고침해 주세요.'); return; }
            closeDetailModal();
            adminEntry = { id: item ? String(item.id) : '', version: item ? submissionVersion(item) : '', name: item ? item.name : '' };
            // 필수 칸이 비면 브라우저가 저장 자체를 막으므로 끄고, saveAdminEntry 에서 직접 검사한다.
            document.getElementById('teacherForm').noValidate = true;
            resetForm();
            hideConnBanner();
            setAdminEntryLabels(item);
            if (item) {
                fillForm(item);
                const lost = lostFormValues(item, getFormValues());
                if (lost.length) showConnBanner('warn', `지금 선택 목록에 없어 비워진 항목이 있습니다. 저장하면 빈칸으로 바뀌니 다시 골라 주세요.\n${lost.join('\n')}`);
            }
            adminEntry.initial = JSON.stringify(getFormValues());
            syncSubmissionState();
            switchTab('admin');
            document.getElementById('teacherName').focus({ preventScroll: true });
        }
        window.openAdminEntry = openAdminEntry;

        function editCurrentSubmission() { if (currentDetailId) openAdminEntry(currentDetailId); }

        // 제출한 뒤 설정에서 부장·부서 이름이 바뀌면 고르기 칸에 넣을 수 없어 비워진다. 모르고 지우지 않게 알려 준다.
        function lostFormValues(item, form) {
            const names = { subject:'발령 (비)교과', deptHead1:'부장 1순위', deptHead2:'부장 2순위', deptHead3:'부장 3순위',
                homeroom1:'담임 1순위', homeroom2:'담임 2순위', homeroom3:'담임 3순위',
                deptDuty1:'행정 1순위 부서', deptDuty2:'행정 2순위 부서', deptDuty3:'행정 3순위 부서',
                deptTask1:'행정 1순위 업무', deptTask2:'행정 2순위 업무', deptTask3:'행정 3순위 업무' };
            return Object.keys(names).filter(key => item[key] && !form[key]).map(key => `${names[key]}: ${item[key]}`);
        }

        function setAdminEntryLabels(item) {
            const on = !!adminEntry;
            const text = (id, value) => { const el = document.getElementById(id); if (el) el.innerText = value; };
            text('adminEntryTitle', item ? `${item.name} 선생님 희망원 수정` : '희망원 직접 입력');
            text('adminEntryPasswordHelp', item
                ? '수정용 비밀번호를 비워 두면 선생님이 정한 비밀번호가 그대로 유지됩니다. 적으면 새 비밀번호로 바뀝니다.'
                : '수정용 비밀번호를 비워 두면 교감만 수정할 수 있고, 적어 두면 접수 기간에 선생님도 불러와 수정할 수 있습니다.');
            text('submitBtnLabel', on ? '저장 (구글 시트)' : '희망원 제출 (구글 시트 전송)');
            // 교감 직접 입력에서는 성명과 발령 (비)교과만 필수다.
            document.querySelectorAll('#teacherForm span').forEach(mark => {
                if (mark.textContent.trim() !== '*') return;
                const control = mark.closest('label')?.control;
                mark.classList.toggle('hidden', on && !['teacherName','teacherSubject'].includes(control?.id));
            });
        }

        function leaveAdminEntry() {
            if (!adminEntry) return;
            adminEntry = null;
            resetForm();
            hideConnBanner();
            document.getElementById('teacherForm').noValidate = false;
            setAdminEntryLabels(null);
            syncSubmissionState();
        }

        function cancelAdminEntry() {
            if (!adminEntry || isSubmitting) return;
            if (JSON.stringify(getFormValues()) !== adminEntry.initial && !confirm('저장하지 않은 내용은 사라집니다. 현황판으로 돌아갈까요?')) return;
            leaveAdminEntry();
            switchTab('admin');
        }

        // 성명·과목은 꼭 있어야 하고, 나머지는 적은 값의 형식만 본다. 첫 오류 칸으로 옮기고 false.
        function validateAdminEntry() {
            if (!validatePreferencesForSubmit()) return false;
            ['transferDate','birthDate'].forEach(id => maskYMD(document.getElementById(id)));
            for (const control of document.getElementById('teacherForm').elements) {
                clearRequiredValidation(control);
                const value = String(control.value || '').trim();
                let message = '';
                if (control.id === 'teacherName' && !value) message = '성명을 입력해 주세요.';
                if (control.id === 'teacherSubject' && (!value || control.selectedOptions[0]?.disabled)) message = '발령 (비)교과를 목록에서 선택해 주세요.';
                if (control.id === 'teacherPassword' && value && !/^\d{4}$/.test(value)) message = control.dataset.minMessage;
                if (message) { control.dataset.requiredValidation = message; control.setCustomValidity(message); }
                const v = control.validity;
                if (v && (v.customError || v.badInput || v.rangeOverflow || v.rangeUnderflow || v.stepMismatch)) {
                    control.focus(); control.reportValidity(); return false;
                }
            }
            return true;
        }

        function emptyEntryFields() {
            const names = { transferDate:'전입일', birthDate:'생년월일', eduCareer:'교육 경력', rankChoice1:'업무 희망 1순위', rankChoice2:'업무 희망 2순위', rankChoice3:'업무 희망 3순위',
                homeroom1:'담임 1순위', homeroom2:'담임 2순위', homeroom3:'담임 3순위',
                deptDuty1:'행정 1순위 부서', deptTask1:'행정 1순위 업무', deptDuty2:'행정 2순위 부서', deptTask2:'행정 2순위 업무', deptDuty3:'행정 3순위 부서', deptTask3:'행정 3순위 업무' };
            const year = Number(systemSettings.academicYear);
            for (let y = year - 1; y >= year - 4; y--) names[`historyDuty${y}`] = `${y}학년도 담당 업무`;
            return Object.keys(names).filter(id => {
                const el = document.getElementById(id);
                // 전입 전 학년도나 업무가 없는 부서처럼 교사용에서도 필수가 아닌 칸은 세지 않는다.
                if (!el || el.value.trim()) return false;
                return id.startsWith('deptTask') ? !el.disabled && el.required : el.required;
            }).map(id => names[id]);
        }

        async function saveAdminEntry() {
            if (!isAdminAuthenticated || !validateAdminEntry()) return;
            const empty = emptyEntryFields();
            if (empty.length && !confirm(`비어 있는 항목이 ${empty.length}개 있습니다.\n\n${empty.join(', ')}\n\n그대로 저장할까요?`)) return;
            calcAge(); calcServiceYears(); calcBojik();
            const session = adminSessionVersion;
            const icon = document.getElementById('submitBtnIcon'), label = document.getElementById('submitBtnLabel');
            isSubmitting = true; syncSubmissionState(); if (label) label.innerText = '저장 중...'; if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            let saved = null;
            try {
                saved = await apiPost('adminSubmit', { adminKey, code: submitCode(), id: adminEntry.id, version: adminEntry.version, data: getFormValues() });
            } catch (err) {
                const message = /알 수 없는 요청/.test(err.message) ? 'Apps Script 가 아직 이전 버전입니다. 새 버전으로 배포한 뒤 다시 저장해 주세요.' : err.message;
                showConnBanner('error', `저장하지 못했습니다: ${message} — 작성 내용은 화면에 그대로 남아 있습니다.`);
                showToast(`저장 실패: ${message}`);
                window.scrollTo(0,0);
            } finally {
                isSubmitting = false; syncSubmissionState(); if (icon) icon.className = 'fa-solid fa-paper-plane';
                if (label) label.innerText = '저장 (구글 시트)';
            }
            if (!saved || session !== adminSessionVersion) return;
            leaveAdminEntry();
            switchTab('admin');
            showToast(saved.message);
            await refreshFromSheet(true);
        }

        function resetForm() {
            document.querySelectorAll('#teacherForm [required]').forEach(clearRequiredValidation); document.getElementById('teacherForm').reset(); ['transferDate','birthDate'].forEach(id => validateDateField(document.getElementById(id))); calcServiceYears(); renderHistoryInputRows(systemSettings.academicYear, true); ['deptDuty1','deptDuty2','deptDuty3'].forEach(id => updateDeptTaskOptions(id)); checkDuplicatePreferences();
            // 접수 기간 안내(warn)는 상태 표시라 남기고, 제출 오류·결과 메시지는 지운다.
            const banner = document.getElementById('connBanner');
            if (banner && banner.dataset.type !== 'warn') hideConnBanner();
        }

        function orderedDutyRanks(item) {
            return [
                {rank: item.rankBujang, label: '부장 교사'},
                {rank: item.rankDamim, label: '담임'},
                {rank: item.rankBidamim, label: '비담임'}
            ].filter(entry => entry.rank !== null && entry.rank !== undefined && String(entry.rank).trim() !== '')
             .sort((a, b) => Number(a.rank) - Number(b.rank));
        }

        // 처음 제출한 순서. 서버는 시트 행 순서로 보내고, 수정 제출은 원래 행에 덮어쓰므로 받은 순서가 곧 처음 제출순이다.
        // (제출 일시는 수정할 때마다 바뀌어 쓸 수 없다.)
        function withSubmitOrder(rows) {
            return (rows || []).map((row, i) => Object.assign({}, row, { order: i + 1 }));
        }

        // 현황표에 보이는 행: 검색어로 거르고 현재 정렬 기준으로 정렬한다.
        function visibleTeacherRows() {
            const search = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
            const filtered = teacherRows.filter(t => !search || (t.name&&t.name.toLowerCase().includes(search)) || (t.subject&&t.subject.toLowerCase().includes(search)));
            filtered.sort((a,b) => {
                let valA = a[currentSortKey] ?? '', valB = b[currentSortKey] ?? '';
                if (currentSortKey === 'serviceYears') {
                    const num = v => String(v).trim() === '' ? NaN : Number(v);
                    const nA = num(valA), nB = num(valB);
                    if (!Number.isFinite(nA)) return Number.isFinite(nB) ? 1 : 0;
                    if (!Number.isFinite(nB)) return -1;
                    return currentSortOrder === 'asc' ? nA - nB : nB - nA;
                }
                if (typeof valA === 'number' && typeof valB === 'number') return currentSortOrder==='asc' ? valA-valB : valB-valA;
                return currentSortOrder==='asc' ? String(valA).localeCompare(String(valB),'ko-KR') : String(valB).localeCompare(String(valA),'ko-KR');
            });
            return filtered;
        }

        function renderTeacherTable() {
            const tbody = document.getElementById('masterTableBody');
            if (!tbody) return;
            const filtered = visibleTeacherRows();
            const rankLabel = t => orderedDutyRanks(t).map(entry => `${esc(entry.rank)}순위: ${esc(entry.label)}`).join(' · ') || '-';
            if (filtered.length === 0) {
                tbody.innerHTML = `<tr><td colspan="9" style="padding:32px;text-align:center;color:${T.text3};">제출된 내역이 없습니다.</td></tr>`;
            } else {
                tbody.innerHTML = filtered.map((t,idx) => `
                    <tr style="border-bottom:1px solid ${T.sep};">
                        <td style="padding:10px 12px;color:${T.text3};">${idx+1}</td>
                        <td style="padding:10px 12px;font-weight:700;color:${T.text};">${esc(t.name)}${entryLabel(t) ? `<span title="${esc(t.entry)}" style="display:block;width:fit-content;margin:3px auto 0;padding:2px 7px;border-radius:7px;background:#EDEBFF;color:#3F3DA8;font-size:10px;font-weight:700;white-space:nowrap;">${entryLabel(t)}</span>` : ''}</td>
                        <td style="padding:10px 12px;color:${T.text2};">${esc(t.subject)}</td>
                        <td style="padding:10px 12px;color:${T.text2};">${esc(t.serviceYears)||'-'}</td>
                        <td style="padding:10px 12px;color:${T.text2};font-size:11px;">${rankLabel(t)}</td>
                        <td style="padding:10px 12px;font-weight:700;color:${t.deptHead1?T.amber:T.text3};">${esc(t.deptHead1)||'미희망'}</td>
                        <td style="padding:10px 12px;color:${T.text};">${esc(t.homeroom1)||'-'}</td>
                        <td style="padding:10px 12px;color:${T.text};">${esc(t.deptDuty1)||'-'}${t.deptTask1?` / ${esc(t.deptTask1)}`:''}</td>
                        <td style="padding:10px 12px;text-align:center;">
                            <span style="display:inline-flex;gap:6px;">
                            <button data-onclick="openDetailModal('${esc(t.id)}')" style="padding:6px 12px;background:#EAF2FF;color:${T.blue};border:none;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">보기</button>
                            <button data-onclick="downloadDetailPDF('${esc(t.id)}')" aria-label="${esc(t.name)} 선생님 희망원 PDF 저장 / 인쇄" title="PDF 저장 / 인쇄" style="padding:6px 10px;background:#EAF2FF;color:${T.blue};border:none;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;"><i class="fa-solid fa-print" style="margin-right:4px;"></i>인쇄</button>
                            </span>
                        </td>
                    </tr>`).join('');
            }
            const total = teacherRows.length;
            const deptHeadApplicants = teacherRows.filter(t => t.deptHead1);
            const homeroom1Count = teacherRows.filter(t => String(t.rankDamim) === '1').length;
            const nonHomeroom1Count = teacherRows.filter(t => String(t.rankBidamim) === '1').length;
            document.getElementById('kpiTotal').innerText = `${total} 명`;
            document.getElementById('kpiDeptHead').innerText = `${deptHeadApplicants.length} 명`;
            document.getElementById('kpiHomeroom').innerText = `${homeroom1Count} 명`;
            document.getElementById('kpiNonHomeroom').innerText = `${nonHomeroom1Count} 명`;
            const listEl = document.getElementById('deptHeadApplicantList');
            if (listEl) {
                listEl.innerHTML = deptHeadApplicants.length === 0 ? `<p style="font-size:12px;color:${T.text3};padding:16px 0;text-align:center;">지망 교사가 없습니다.</p>` :
                    deptHeadApplicants.map(t => `<div style="padding:10px 12px;background:#FFF7E8;border-radius:12px;font-size:12px;display:flex;justify-content:space-between;align-items:center;"><div><span style="font-weight:700;color:#8A5A00;">${esc(t.name)}</span><span style="color:#B07800;margin-left:4px;">(${esc(t.subject)})</span></div><span style="background:#FFE2AD;color:#6B4400;font-size:10px;font-weight:700;padding:3px 8px;border-radius:8px;">${esc(t.deptHead1)}</span></div>`).join('');
            }
            renderHomeroomLists();
        }

        function renderHomeroomLists() {
            const container = document.getElementById('homeroomApplicantGroupList');
            if (!container) return;
            const categories = [
                { key:'1학년', title:'1학년 담임 (1순위)', bg:'#EAF2FF', text:T.blue },
                { key:'2학년', title:'2학년 담임 (1순위)', bg:'#EDEBFF', text:T.indigo },
                { key:'3학년', title:'3학년 담임 (1순위)', bg:'#E6FBEF', text:'#1F7A3B' },
                { key:'비담임', title:'비담임 희망 (1순위)', bg:'#FFF2F1', text:'#B3261E' }
            ];
            // 학년별 목록은 업무 희망에서 담임을 1순위로 고른 교사부터 2·3순위 순으로, 같은 순위끼리는 처음 제출순으로 보여 준다.
            const damimRank = t => /^[123]$/.test(String(t.rankDamim)) ? Number(t.rankDamim) : 9;
            let html = '';
            categories.forEach(cat => {
                let applicants = cat.key === '비담임'
                    ? teacherRows.filter(t => String(t.rankBidamim) === '1')
                    : teacherRows.filter(t => t.homeroom1 && String(t.homeroom1).includes(cat.key)).sort((a, b) => damimRank(a) - damimRank(b));
                html += `
                <div style="background:${cat.bg};border-radius:14px;padding:12px;display:flex;flex-direction:column;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(0,0,0,0.06);">
                        <span style="font-weight:700;font-size:12px;color:${cat.text};">${cat.title}</span>
                        <span style="background:${cat.text};color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;">${applicants.length}명</span>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;max-height:190px;">
                        ${applicants.length===0 ? `<p style="font-size:11px;color:${T.text3};padding:8px 0;text-align:center;">지원 교사 없음</p>` : applicants.map(t => `<div style="background:rgba(255,255,255,0.85);border-radius:10px;padding:8px 10px;font-size:12px;display:flex;justify-content:space-between;align-items:center;"><div><span style="font-weight:700;color:${T.text};">${esc(t.name)}</span><span style="color:${T.text2};margin-left:4px;">(${esc(t.subject)})</span></div><span style="font-size:10px;color:${T.text3};font-weight:600;">${cat.key !== '비담임' && damimRank(t) < 9 ? `담임 ${damimRank(t)}순위 · ` : ''}${esc(t.serviceYears)||'-'}년</span></div>`).join('')}
                    </div>
                </div>`;
            });
            container.innerHTML = html;
        }

        function handleSort(key) {
            if (currentSortKey === key) currentSortOrder = currentSortOrder === 'asc' ? 'desc' : 'asc';
            else { currentSortKey = key; currentSortOrder = 'asc'; }
            renderTeacherTable();
        }

        function openDetailModal(id) {
            const item = teacherRows.find(t => String(t.id) === String(id));
            if (!item) return;
            currentDetailId = item.id;
            document.getElementById('detailTeacherTitle').innerText = `${item.name} 선생님 희망원 상세 내역`;
            let historyRowsHtml = '';
            (item.history||[]).forEach(h => { historyRowsHtml += `<tr style="border-bottom:1px solid ${T.sep};"><td style="padding:6px 8px;text-align:center;font-weight:700;background:${T.fill};width:64px;">${esc(h.year)}</td><td style="padding:6px 8px;">${esc(h.duty)||'-'}</td></tr>`; });
            const body = document.getElementById('detailModalBody');
            body.innerHTML = `
                <div class="detail-personal-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;background:${T.fill};padding:14px;border-radius:14px;">
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">성명</strong><span style="font-weight:700;color:${T.text};">${esc(item.name)}</span></div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">발령 (비)교과</strong>${esc(item.subject)||'-'}</div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">전입일</strong>${esc(item.transferDate)||'-'}</div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">근속 경력</strong>${esc(item.serviceYears)||'-'}</div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">생년월일</strong>${esc(item.birthDate)||'-'}</div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">연령</strong>${esc(item.age)||'-'}</div>
                    <div><strong style="color:${T.text3};display:block;font-weight:600;">비고</strong>${esc(item.note)||'-'}</div>
                </div>
                <div style="margin-top:14px;">
                    <h4 style="font-weight:700;color:${T.text};margin:0 0 8px;font-size:13px;">경력 사항 — 이전 4개년 담당 업무</h4>
                    <table style="width:100%;border-collapse:collapse;border:1px solid ${T.sep};border-radius:10px;overflow:hidden;font-size:12px;">
                        <tbody>${historyRowsHtml}</tbody>
                    </table>
                    <div class="detail-career-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;background:${T.fill};padding:12px 14px;border-radius:12px;margin-top:8px;font-size:12px;">
                        <div><strong style="color:${T.text3};display:block;font-weight:600;">교육 경력</strong>${esc(String(item.eduCareer || '').replace(/,/g, '.'))||'-'}</div>
                        <div><strong class="two-line-label" style="color:${T.text3};display:block;font-weight:600;"><span>부장 교사 경력</span><span>(고등학교)</span></strong>${esc(item.bojikHigh)||'-'}</div>
                        <div><strong class="two-line-label" style="color:${T.text3};display:block;font-weight:600;"><span>부장 교사 경력</span><span>(중학교)</span></strong>${esc(item.bojikMiddle)||'-'}</div>
                        <div><strong style="color:${T.text3};display:block;font-weight:600;">부장 교사 경력 합계</strong>${esc(item.bojikTotal)||'-'}</div>
                    </div>
                </div>
                <div class="detail-preferences-grid" style="background:#EAF2FF;padding:14px;border-radius:14px;margin-top:14px;font-size:12px;">
                    <div><strong style="color:${T.blue};display:block;font-weight:700;margin-bottom:4px;">업무 희망 순위</strong>${orderedDutyRanks(item).map(entry => `<p style="margin:2px 0;">${esc(entry.rank)}순위: ${esc(entry.label)}</p>`).join('') || '<p style="margin:2px 0;">-</p>'}</div>
                    <div><strong style="color:${T.blue};display:block;font-weight:700;margin-bottom:4px;">부장 교사 희망</strong><p style="margin:2px 0;">1순위: ${esc(item.deptHead1)||'-'}</p><p style="margin:2px 0;">2순위: ${esc(item.deptHead2)||'-'}</p><p style="margin:2px 0;">3순위: ${esc(item.deptHead3)||'-'}</p></div>
                    <div><strong style="color:${T.blue};display:block;font-weight:700;margin-bottom:4px;">담임 희망 학년</strong><p style="margin:2px 0;">1순위: ${esc(item.homeroom1)||'-'}</p><p style="margin:2px 0;">2순위: ${esc(item.homeroom2)||'-'}</p><p style="margin:2px 0;">3순위: ${esc(item.homeroom3)||'-'}</p></div>
                    <div><strong style="color:${T.blue};display:block;font-weight:700;margin-bottom:4px;">행정 업무 희망</strong><p style="margin:2px 0;">1순위: ${esc(item.deptDuty1)||'-'}${item.deptTask1?` / ${esc(item.deptTask1)}`:''}</p><p style="margin:2px 0;">2순위: ${esc(item.deptDuty2)||'-'}${item.deptTask2?` / ${esc(item.deptTask2)}`:''}</p><p style="margin:2px 0;">3순위: ${esc(item.deptDuty3)||'-'}${item.deptTask3?` / ${esc(item.deptTask3)}`:''}</p></div>
                </div>
                ${item.comments ? `<div style="background:${T.fill};padding:12px 14px;border-radius:14px;margin-top:12px;font-size:12px;"><strong style="color:${T.text};display:block;font-weight:700;">업무 분장 배정 시 고려 사항</strong><p style="margin-top:4px;white-space:pre-wrap;">${esc(item.comments)}</p></div>` : ''}
                <div style="text-align:right;font-size:10px;color:${T.text3};margin-top:12px;">${item.entry ? `${esc(item.entry)} / ` : ''}제출 일시: ${esc(item.submittedAt)} / 제출 ID: ${esc(item.id)}</div>`;
            openModal('detailModal');
        }
        window.openDetailModal = openDetailModal;

        function closeDetailModal() { closeModal('detailModal'); currentDetailId = null; }

        async function deleteCurrentSubmission() {
            if (!currentDetailId || !isAdminAuthenticated) return;
            const item = teacherRows.find(t => String(t.id) === String(currentDetailId));
            const who = item ? `${item.name} 선생님(${item.subject})의` : '해당';
            if (!confirm(`${who} 제출 내역을 구글 시트에서 삭제합니다.\n삭제 후에는 되돌릴 수 없습니다. 계속할까요?`)) return;
            try { const result = await apiPost('delete', { adminKey, id: currentDetailId }); closeDetailModal(); await refreshFromSheet(true); showToast(result.message || '삭제되었습니다.'); }
            catch (err) { showToast(`삭제 실패: ${err.message}`); }
        }

        async function clearAllData() {
            if (!isAdminAuthenticated) return;
            if (!confirm(`구글 시트에 저장된 제출 내역 ${teacherRows.length}건을 모두 삭제합니다.\n되돌릴 수 없습니다. 계속할까요?`)) return;
            const typed = prompt("실수 방지를 위해 확인합니다.\n삭제하려면 아래에 '전체삭제' 라고 입력하세요.");
            if (typed !== '전체삭제') { showToast('입력이 일치하지 않아 취소되었습니다.'); return; }
            try { const result = await apiPost('clear', { adminKey }); await refreshFromSheet(true); showToast(result.message || '모든 데이터가 삭제되었습니다.'); }
            catch (err) { showToast(`삭제 실패: ${err.message}`); }
        }

        // 엑셀이 수식으로 실행할 수 있는 글자(= + - @)로 시작하면 앞에 작은따옴표를 붙여 글자로 연다.
        function csvCell(v) {
            const s = String(v ?? '');
            return `"${(/^\s*[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g,'""')}"`;
        }

        function exportToCSV() {
            if (teacherRows.length === 0) { showToast("다운로드할 데이터가 없습니다."); return; }
            const headers = ["제출 일시","성명","발령 (비)교과","전입일","근속 경력","생년월일","연령","비고","교육 경력","부장 교사 경력(고등학교)","부장 교사 경력(중학교)","부장 교사 경력(합계)","순위_부장","순위_담임","순위_비담임","부장1순위","부장2순위","부장3순위","담임1순위","담임2순위","담임3순위","행정1_부서","행정1_업무","행정2_부서","행정2_업무","행정3_부서","행정3_업무","고려 사항","담당 업무이력JSON","교감 입력 구분"];
            let csvContent = "\uFEFF" + headers.join(",") + "\n";
            teacherRows.forEach(t => {
                const row = [t.submittedAt,t.name,t.subject,t.transferDate,t.serviceYears,t.birthDate,t.age,t.note,String(t.eduCareer || '').replace(/,/g, '.'),t.bojikHigh,t.bojikMiddle,t.bojikTotal,t.rankBujang,t.rankDamim,t.rankBidamim,t.deptHead1,t.deptHead2,t.deptHead3,t.homeroom1,t.homeroom2,t.homeroom3,t.deptDuty1,t.deptTask1,t.deptDuty2,t.deptTask2,t.deptDuty3,t.deptTask3,t.comments,JSON.stringify(t.history||[]),t.entry].map(csvCell);
                csvContent += row.join(",") + "\n";
            });
            const blob = new Blob([csvContent], { type:'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url); link.setAttribute("download", `${systemSettings.schoolName}_${systemSettings.academicYear}학년도_업무 분장희망현황.csv`);
            document.body.appendChild(link); link.click(); document.body.removeChild(link);
            showToast("전체 데이터 엑셀(CSV) 파일 다운로드가 시작되었습니다.");
        }

        function openEditModal() {
            const nameEl = document.getElementById('editName');
            if (nameEl) nameEl.value = document.getElementById('teacherName')?.value || '';
            const pwEl = document.getElementById('editPassword');
            if (pwEl) pwEl.value = '';
            const msg = document.getElementById('editModalMsg');
            if (msg) msg.classList.add('hidden');
            openModal('editModal');
        }
        window.openEditModal = openEditModal;
        function closeEditModal() { closeModal('editModal'); }
        window.closeEditModal = closeEditModal;

        function showEditMsg(type, message) {
            const el = document.getElementById('editModalMsg');
            if (!el) return;
            const styles = { error:'background:#FFF2F1;color:#B3261E', info:'background:#EAF9EE;color:#1F7A3B' };
            el.style.cssText = `border-radius:12px;padding:10px 12px;font-size:11.5px;font-weight:600;line-height:1.6;margin-bottom:12px;${styles[type]||styles.info}`;
            el.innerHTML = esc(message).replace(/\n/g,'<br>');
            el.classList.remove('hidden');
        }

        function fillForm(d) {
            document.querySelectorAll('#teacherForm [required]').forEach(clearRequiredValidation);
            const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
            set('teacherName', d.name);
            const subject = document.getElementById('teacherSubject');
            if (d.subject && !Array.from(subject.options).some(option => option.value === d.subject)) {
                const legacy = new Option(d.subject + ' (현재 목록에 없음)', d.subject);
                legacy.disabled = true; subject.add(legacy);
            }
            set('teacherSubject', d.subject); set('transferDate', d.transferDate);
            set('serviceYears', d.serviceYears); set('birthDate', d.birthDate); set('teacherAge', d.age); set('teacherNote', d.note);
            set('eduCareer', String(d.eduCareer || '').replace(/,/g, '.')); set('bojikHigh', d.bojikHigh); set('bojikMiddle', d.bojikMiddle); set('bojikTotal', d.bojikTotal);
            ['rankChoice1','rankChoice2','rankChoice3'].forEach(id => set(id, ''));
            [['bujang',d.rankBujang],['damim',d.rankDamim],['bidamim',d.rankBidamim]].forEach(([duty,rank]) => {
                if (/^[123]$/.test(String(rank))) set('rankChoice' + rank, duty);
            });
            set('deptHead1', d.deptHead1); set('deptHead2', d.deptHead2); set('deptHead3', d.deptHead3);
            set('homeroom1', d.homeroom1); set('homeroom2', d.homeroom2); set('homeroom3', d.homeroom3);
            set('deptDuty1', d.deptDuty1); set('deptDuty2', d.deptDuty2); set('deptDuty3', d.deptDuty3);
            ['1','2','3'].forEach(n => updateDeptTaskOptions('deptDuty' + n, d['deptTask' + n] || ''));
            set('teacherComments', d.comments);
            renderHistoryInputRows(systemSettings.academicYear, true);
            ['transferDate','birthDate'].forEach(id => maskYMD(document.getElementById(id)));
            applyTransferYearToHistory(); calcServiceYears();
            (d.history||[]).forEach(h => set(`historyDuty${h.year}`, h.duty));
            checkDuplicatePreferences();
        }

        async function handleLoadForEdit(e) {
            e.preventDefault();
            if (!validateRequiredFields(document.getElementById('editName').form)) return;
            const name = document.getElementById('editName').value.trim();
            const password = document.getElementById('editPassword').value;
            const btn = document.getElementById('editLoadBtn');
            if (!name || !password) { showEditMsg('error','성명과 비밀번호를 모두 입력해 주세요.'); return; }
            if (btn) { btn.disabled = true; btn.innerText = '조회 중...'; }
            try {
                const data = await apiPost('fetchOne', { code: submitCode(), name, password });
                if (!data.row) throw new Error('일치하는 제출 내역이 없습니다. 성명과 비밀번호를 확인해 주세요.');
                fillForm(data.row);
                document.getElementById('teacherPassword').value = password;
                closeEditModal();
                switchTab('teacher');
                showConnBanner('info', `${name} 선생님의 기존 제출 내용을 불러왔습니다. 수정 후 다시 제출하시면 내용이 갱신됩니다.`);
                showToast('기존 제출 내용을 불러왔습니다.');
            } catch (err) { showEditMsg('error', err.message); }
            finally { if (btn) { btn.disabled = false; btn.innerText = '불러오기'; } }
        }
        window.handleLoadForEdit = handleLoadForEdit;

        function showToast(message) {
            const toast = document.getElementById('toast'), toastMsg = document.getElementById('toastMsg');
            if (!toast || !toastMsg) return;
            toastMsg.innerText = message;
            toast.style.transform = 'translate(-50%,0)'; toast.style.opacity = '1'; toast.style.pointerEvents = 'auto';
            clearTimeout(window.__toastTimer);
            window.__toastTimer = setTimeout(() => { toast.style.transform = 'translate(-50%,80px)'; toast.style.opacity = '0'; toast.style.pointerEvents = 'none'; }, 3000);
        }

        var activeModal = null;
        var modalReturnFocus = null;
        var modalBackgroundState = new Map();
        function modalFocusables(modal) {
            return [...modal.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')]
                .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
        }
        function openModal(id) {
            const modal = document.getElementById(id);
            if (!modal || activeModal === modal) return;
            if (activeModal) closeModal(activeModal.id);
            modalReturnFocus = document.activeElement;
            activeModal = modal;
            modal.classList.remove('hidden');
            modalBackgroundState.clear();
            for (const el of document.getElementById('appRoot').children) {
                if (el === modal) continue;
                modalBackgroundState.set(el, el.inert);
                el.inert = true;
            }
            const target = modalFocusables(modal)[0] || modal;
            target.focus();
        }
        function closeModal(id) {
            const modal = document.getElementById(id);
            if (!modal) return;
            modal.classList.add('hidden');
            if (activeModal !== modal) return;
            for (const [el, inert] of modalBackgroundState) el.inert = inert;
            modalBackgroundState.clear();
            activeModal = null;
            const target = modalReturnFocus; modalReturnFocus = null;
            if (target && target.isConnected && target.getClientRects().length) target.focus();
        }
        function initAccessibility() {
            if (window.__dutyA11yReady) return;
            window.__dutyA11yReady = true;
            document.querySelectorAll('#appRoot label').forEach(label => {
                const control = label.parentElement.querySelector('input,select,textarea');
                if (control && control.id) label.htmlFor = control.id;
            });
            const names = {teacherComments:'업무 분장 배정 시 고려 사항',deptTask1:'1순위 담당 희망 업무',deptTask2:'2순위 담당 희망 업무',deptTask3:'3순위 담당 희망 업무',adminPasswordInput:'관리자 비밀번호',searchInput:'성명 또는 과목 검색'};
            document.querySelectorAll('#appRoot input,#appRoot select,#appRoot textarea').forEach(control => {
                if (!control.labels.length && !control.hasAttribute('aria-label')) control.setAttribute('aria-label',names[control.id] || control.placeholder || control.id);
            });
            document.querySelectorAll('.modal-overlay').forEach(modal => {
                modal.setAttribute('role',modal.id === 'duplicateWarningModal' ? 'alertdialog' : 'dialog'); modal.setAttribute('aria-modal','true'); modal.tabIndex = -1;
                const title = modal.querySelector('h3');
                if (title) { if (!title.id) title.id = modal.id + 'Title'; modal.setAttribute('aria-labelledby',title.id); }
            });
            document.addEventListener('blur', event => {
                const control = event.target;
                if (control.id === 'transferDate' || control.id === 'birthDate') {
                    maskYMD(control);
                    if (control.id === 'birthDate') calcAge(); else { applyTransferYearToHistory(); calcServiceYears(); }
                }
                if (control.id === 'eduCareer') normalizeEduCareer(control);
            }, true);
            ['input','change'].forEach(type => document.addEventListener(type, event => clearRequiredValidation(event.target)));
            document.addEventListener('invalid', event => {
                const control = event.target;
                if (document.getElementById('teacherForm').contains(control) && control.dataset.duplicateMessage) {
                    event.preventDefault(); showDuplicatePopup(control);
                }
            },true);
            document.addEventListener('keydown', event => {
                if (!activeModal) return;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    const close = {editModal:closeEditModal,settingsModal:closeSettingsModal,detailModal:closeDetailModal,duplicateWarningModal:closeDuplicatePopup};
                    close[activeModal.id]();
                } else if (event.key === 'Tab') {
                    const focusable = modalFocusables(activeModal);
                    const first = focusable[0], last = focusable[focusable.length - 1];
                    if (!first) { event.preventDefault(); activeModal.focus(); }
                    else if (event.shiftKey && (document.activeElement === first || !activeModal.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
                    else if (!event.shiftKey && (document.activeElement === last || !activeModal.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
                }
            });
            document.addEventListener('focusin', event => {
                if (activeModal && !activeModal.contains(event.target)) (modalFocusables(activeModal)[0] || activeModal).focus();
            });
        }
