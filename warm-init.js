(function(id){
  try { if (localStorage.getItem('bloom_cookie_consent') === 'declined') return; } catch (e) {}
  window.pulse=window.pulse||function(){(pulse.q=pulse.q||[]).push(arguments)};
  var s=document.createElement('script');s.async=1;
  s.src='https://cdn.menoinfra.com/p/'+id+'.js';
  document.head.appendChild(s);
})('cf15f536-b235-4ba9-85a4-e08eec724af0');
