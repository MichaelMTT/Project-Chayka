// Runs inside the window under --smoke. Expects the October 22 Ottawa fixture.
module.exports = `(async()=>{
      if(!location.search.includes('home=yes')) Array.from(document.querySelectorAll('header button')).find(b=>b.textContent.trim()==='Open franchise').click()
      for(let i=0;i<600;i++){
        await new Promise(r=>setTimeout(r,100))
        if(document.querySelector('.dashboard')){
          if(!['Ottawa Senators','October 22, 2026','Belleville Senators','Stephen Halliday','88 games','6–3–1','Anton Wahlberg','Carter Yakemchuk'].every(v=>document.body.innerText.includes(v)))return false
          const range=document.querySelector('select[aria-label="Schedule range"]')
          range.value='Results'
          range.dispatchEvent(new Event('change',{bubbles:true}))
          await new Promise(r=>setTimeout(r,200))
          if(!['W 8–3','W 4–2','L 2–3 SO','W 5–4 OT'].every(v=>document.body.innerText.includes(v)))return false
          if(document.querySelectorAll('.recharts-bar-rectangle').length===0)continue
          const first=document.querySelector('.person')
          const name=first.querySelector('strong').lastChild.textContent
          first.click()
          await new Promise(r=>setTimeout(r,300))
          const pause=()=>new Promise(r=>setTimeout(r,300))
          const tab=async name=>{Array.from(document.querySelectorAll('header button')).find(b=>b.innerText===name).click();await pause()}
          const check=(name,ok)=>{if(!ok)throw Error('Failed '+name+' '+document.querySelectorAll('main tbody tr').length+' '+document.body.innerText.slice(0,650))}
          const has=text=>document.body.innerText.includes(text)
          const change=async(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));await pause()}
          check('profile',document.querySelector('dialog h1')?.innerText===name)
          for(const [tabName, expected] of [['Statistics','Season statistics'],['Player attributes','Attributes'],['Portrait','Blue Line only'],['Overview','Born']]){
            const control=Array.from(document.querySelectorAll('.profileNav button')).find(b=>b.textContent===tabName)
            check(tabName,!!control)
            control.click()
            await pause()
            check(tabName+' content',document.querySelector('dialog > section:not(.editbox):not([hidden])')?.textContent.includes(expected))
          }
          document.querySelector('dialog button').click()
          await pause()
          await tab('Results')
          check('roster tools collapsed',!document.querySelector('.secondaryTools details[open]') && document.querySelector('.secondaryTools')?.textContent.includes('Open roster copy in Faceoff')&&!document.querySelector('main').textContent.includes('Import same-day edits'))
          check('no game launch controls',!document.querySelector('main').textContent.includes('Advance one day')&&!has('Simulate and save'))
          const apply = Array.from(document.querySelectorAll('main button')).find(b=>b.innerText==='Apply latest export')
          check('no export to apply',has('Active save ·') ? apply?.disabled : !apply)
          check('completed games',has('Save matches this snapshot')&&document.querySelectorAll('main tbody tr').length===14)
          await tab('Roster')
          check('NHL',document.querySelectorAll('main tbody tr').length===23)
          check('line units',Array.from(document.querySelectorAll('main details')).find(el=>el.querySelector('summary')?.textContent.startsWith('Line combinations'))?.querySelectorAll('select').length===38)
          const tim=Array.from(document.querySelectorAll('tbody button')).find(el=>el.innerText.includes('Tim St'))
          tim.click()
          await pause()
          const editButton=()=>Array.from(document.querySelectorAll('dialog button')).find(b=>b.innerText==='Edit player')
          check('editor button',!!editButton())
          editButton().click()
          await pause()
          const button=label=>Array.from(document.querySelectorAll('dialog button')).find(b=>b.innerText.startsWith(label))
          for(let i=0;i<10&&!button('Attributes');i++)await pause()
          check('attributes',!!button('Attributes'))
          button('Attributes').click()
          await pause()
          const speed=Array.from(document.querySelectorAll('.editgrid label')).find(l=>l.innerText.startsWith('Speed')).querySelector('input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(speed,'94')
          speed.dispatchEvent(new Event('input',{bubbles:true}))
          await pause()
          button('Review changes').click()
          for(let i=0;i<20&&!button('Overwrite');i++)await pause()
          check('verified preview',!!button('Overwrite')&&has('1 growth values'))
          check('save choices',Array.from(document.querySelectorAll('.saveActions button')).map(b=>b.innerText).join(',')==='Overwrite,Export,Cancel')
          button('Cancel').click()
          await pause()
          check('cancel returns to edits',!button('Overwrite')&&speed.value==='94')
          check('dirty state',document.querySelector('.editbox')?.dataset.dirty==='true')
          button('Reset all').click()
          await pause()
          check('reset state',document.querySelector('.editbox')?.dataset.dirty==='false')
          check('details',has('Playmaker')&&has('Deking')&&has('Germany')&&has('Elite potential'))
          document.querySelector('dialog button').click()
          await pause()
          const assignment=()=>document.querySelector('select[aria-label^="Assignment for Tim St"]')
          if(assignment()?.value===''){
            await change(assignment(),'AHL')
            check('assignment',document.querySelectorAll('main tbody tr').length===22)
            await tab('Salary cap')
            await change(document.querySelector('[aria-label="Cap scenario"]'),'Local plan')
            check('planned hit',!document.querySelector('.summary').innerText.includes('$97,770,000'))
            await tab('Roster')
            Array.from(document.querySelectorAll('main button')).find(b=>b.innerText.startsWith('AHL ')).click()
            await pause()
            await change(assignment(),'')
          }
          await tab('Salary cap')
          check('salary',has('$97,770,000')&&has('$104,000,000')&&has('2026/27'))
          await tab('Statistics')
          check('skaters',has('621 team stat lines'))
          await change(document.querySelector('[aria-label="Player group"]'),'Goalies')
          check('goalies',has('Linus Ullmark')&&has('0.927'))
          await change(document.querySelector('[aria-label="Player group"]'),'Teams')
          const statsRows='main > section.sheet > table > tbody'
          check('team results',document.querySelectorAll(statsRows+' tr').length===32)
          const ott=Array.from(document.querySelectorAll(statsRows+' button')).find(b=>b.innerText==='Ottawa Senators')
          check('team rates',ott.closest('tr').innerText.includes('2.70'))
          ott.click()
          await pause()
          check('Ottawa scoring',document.querySelector(statsRows+' tr').innerText.includes('Tim St'))
          Array.from(document.querySelectorAll('header button')).find(b=>b.innerText==='League').click()
          await new Promise(r=>setTimeout(r,300))
          const input=document.querySelector('main input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Granlund')
          input.dispatchEvent(new Event('input',{bubbles:true}))
          await new Promise(r=>setTimeout(r,300))
          return document.body.innerText.includes('Granlund') && document.body.innerText.includes('ANNUAL SALARY')
        }
      }
      return false
    })()`;
