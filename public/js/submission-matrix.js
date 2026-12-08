/**
 * 강좌별 학생 과제 제출 여부 매트릭스 (제출: 10점 / 미제출: 0점) 공용 렌더러
 */
const SubmissionMatrix = (() => {
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function cleanTitleText(title) {
    return String(title || '').replace(/\*\*/g, '').trim();
  }

  function csvEscape(value) {
    const str = String(value === null || value === undefined ? '' : value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  async function fetchStatus(courseId) {
    const response = await fetch(`/api/courses/${courseId}/submission-status`);
    if (!response.ok) {
      let errMsg = '제출 여부 데이터를 불러오지 못했습니다.';
      try {
        const errData = await response.json();
        if (errData && errData.error) errMsg = errData.error;
      } catch (e) { }
      throw new Error(errMsg);
    }
    return response.json();
  }

  function render(data, elements, options = {}) {
    const { theadEl, tbodyEl, tfootEl, countBadgeEl } = elements;
    const { assignments = [], students = [] } = data || {};
    const onSubmittedClick = typeof options.onSubmittedClick === 'function' ? options.onSubmittedClick : null;

    if (countBadgeEl) {
      countBadgeEl.textContent = `${students.length}명 · ${assignments.length}과제`;
    }

    // 1. 테이블 헤더 렌더링
    let headHtml = '<tr>';
    headHtml += '<th class="matrix-sticky-col matrix-col-id">학번</th>';
    headHtml += '<th class="matrix-sticky-col-2 matrix-col-name">학생 이름</th>';

    if (assignments.length === 0) {
      headHtml += '<th style="text-align: center;">등록된 과제</th>';
    } else {
      assignments.forEach((ass, idx) => {
        const cleanTitle = cleanTitleText(ass.title);
        headHtml += `
          <th class="matrix-col-ass" title="${escapeHtml(cleanTitle)}">
            <div class="matrix-ass-num">과제 ${idx + 1}</div>
            <div class="matrix-ass-title">${escapeHtml(cleanTitle)}</div>
          </th>
        `;
      });
    }

    headHtml += '<th class="matrix-col-total">제출 점수 합계</th>';
    headHtml += '</tr>';
    theadEl.innerHTML = headHtml;

    // 2. 학생 행 렌더링
    tbodyEl.innerHTML = '';
    const totalCols = 3 + (assignments.length > 0 ? assignments.length : 1);

    if (students.length === 0) {
      tbodyEl.innerHTML = `
        <tr>
          <td colspan="${totalCols}" style="text-align: center; color: var(--text-light); padding: 2.25rem 0;">
            이 강좌에 등록된 학생이 없습니다.
          </td>
        </tr>
      `;
      if (tfootEl) tfootEl.innerHTML = '';
      return;
    }

    let sumTotalScore = 0;

    students.forEach(student => {
      sumTotalScore += student.total_score || 0;
      const hasMissing = assignments.length > 0 && student.submitted_count < assignments.length;

      const tr = document.createElement('tr');
      tr.className = 'submission-matrix-row';
      tr.dataset.username = String(student.username || '').toLowerCase();
      tr.dataset.name = String(student.name || '').toLowerCase();
      tr.dataset.hasMissing = hasMissing ? 'true' : 'false';

      let rowHtml = `
        <td class="matrix-sticky-col matrix-col-id" style="font-weight: 600; color: var(--text-main);">${escapeHtml(student.username)}</td>
        <td class="matrix-sticky-col-2 matrix-col-name" style="font-weight: 600; color: var(--text-main);">${escapeHtml(student.name)}</td>
      `;

      if (assignments.length === 0) {
        rowHtml += '<td style="text-align: center; color: var(--text-light); font-size: 0.82rem;">과제 없음</td>';
      } else {
        assignments.forEach(ass => {
          const status = student.submissions ? student.submissions[ass.id] : null;
          const isSubmitted = Boolean(status && status.submitted);
          const score = isSubmitted ? 10 : 0;

          if (isSubmitted) {
            const subTime = status.submitted_at ? new Date(status.submitted_at).toLocaleString() : '';
            const tooltip = `제출 완료 (10점)${status.file_name ? ' · ' + status.file_name : ''}${subTime ? ' · ' + subTime : ''}`;
            const clickableClass = onSubmittedClick && status.submission_id ? 'sub-score-clickable' : '';
            const dataAttrs = status.submission_id
              ? `data-sub-id="${status.submission_id}" data-student-name="${escapeHtml(student.name)}" data-ass-title="${escapeHtml(cleanTitleText(ass.title))}"`
              : '';
            rowHtml += `
              <td style="text-align: center;">
                <span class="sub-score-badge sub-score-10 ${clickableClass}" title="${escapeHtml(tooltip)}" ${dataAttrs}>${score}</span>
              </td>
            `;
          } else {
            rowHtml += `
              <td style="text-align: center;">
                <span class="sub-score-badge sub-score-0" title="미제출 (0점)">${score}</span>
              </td>
            `;
          }
        });
      }

      const isAllDone = assignments.length > 0 && student.submitted_count === assignments.length;
      const totalColor = isAllDone ? 'var(--success)' : (student.total_score > 0 ? 'var(--primary)' : 'var(--text-muted)');

      rowHtml += `
        <td class="matrix-col-total">
          <strong style="color: ${totalColor};">${student.total_score}</strong>
          <span style="color: var(--text-light); font-size: 0.78rem;"> / ${student.max_score}점 (${student.submitted_count}/${assignments.length})</span>
        </td>
      `;

      tr.innerHTML = rowHtml;
      tbodyEl.appendChild(tr);
    });

    if (onSubmittedClick) {
      tbodyEl.querySelectorAll('.sub-score-clickable').forEach(badge => {
        badge.addEventListener('click', () => {
          const subId = Number(badge.dataset.subId);
          if (subId) {
            onSubmittedClick(subId, badge.dataset.studentName, badge.dataset.assTitle);
          }
        });
      });
    }

    // 3. 요약 푸터 행 렌더링
    if (tfootEl) {
      if (assignments.length === 0) {
        tfootEl.innerHTML = '';
      } else {
        const avgScore = Math.round((sumTotalScore / students.length) * 10) / 10;
        let footHtml = '<tr class="matrix-summary-row">';
        footHtml += '<td class="matrix-sticky-col matrix-col-id" colspan="2" style="font-weight: 700; color: var(--text-main);">과제별 제출 인원</td>';
        assignments.forEach(ass => {
          const cnt = ass.submitted_count || 0;
          const total = ass.total_students || students.length;
          const allSub = total > 0 && cnt === total;
          footHtml += `
            <td style="text-align: center; font-size: 0.8rem; font-weight: 600; color: ${allSub ? 'var(--success)' : 'var(--text-muted)'};">
              ${cnt}/${total}명
            </td>
          `;
        });
        footHtml += `<td class="matrix-col-total" style="font-size: 0.8rem; font-weight: 700; color: var(--primary);">평균 ${avgScore}점</td>`;
        footHtml += '</tr>';
        tfootEl.innerHTML = footHtml;
      }
    }
  }

  function filterRows(tbodyEl, keyword = '', filterMode = 'all') {
    if (!tbodyEl) return;
    const normalized = String(keyword || '').trim().toLowerCase();
    const rows = tbodyEl.querySelectorAll('.submission-matrix-row');

    const existingEmpty = tbodyEl.querySelector('.matrix-empty-filter-row');
    if (existingEmpty) existingEmpty.remove();

    if (rows.length === 0) return;

    let visibleCount = 0;
    rows.forEach(row => {
      const u = row.dataset.username || '';
      const n = row.dataset.name || '';
      const hasMissing = row.dataset.hasMissing === 'true';

      const matchesKeyword = !normalized || u.includes(normalized) || n.includes(normalized);
      const matchesFilter = filterMode !== 'missing' || hasMissing;

      if (matchesKeyword && matchesFilter) {
        row.style.display = '';
        visibleCount++;
      } else {
        row.style.display = 'none';
      }
    });

    if (visibleCount === 0) {
      const colCount = rows[0].children.length || 3;
      const emptyTr = document.createElement('tr');
      emptyTr.className = 'matrix-empty-filter-row';
      emptyTr.innerHTML = `
        <td colspan="${colCount}" style="text-align: center; color: var(--text-light); padding: 1.75rem 0;">
          조건에 일치하는 학생이 없습니다.
        </td>
      `;
      tbodyEl.appendChild(emptyTr);
    }
  }

  function downloadCsv(data) {
    if (!data || !data.course) return;
    const { course, assignments = [], students = [] } = data;

    const header = [
      '학번',
      '학생 이름',
      ...assignments.map((ass, idx) => `과제${idx + 1}: ${cleanTitleText(ass.title)}`),
      '제출 과제 수',
      '총점',
      '만점'
    ];

    const lines = [header.map(csvEscape).join(',')];

    students.forEach(student => {
      const scores = assignments.map(ass => {
        const status = student.submissions ? student.submissions[ass.id] : null;
        return status && status.submitted ? 10 : 0;
      });
      const row = [
        student.username,
        student.name,
        ...scores,
        student.submitted_count,
        student.total_score,
        student.max_score
      ];
      lines.push(row.map(csvEscape).join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const safeCourseTitle = String(course.title || 'course').replace(/[\\/:*?"<>|]/g, '_');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeCourseTitle}_과제제출여부.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return {
    fetchStatus,
    render,
    filterRows,
    downloadCsv
  };
})();
